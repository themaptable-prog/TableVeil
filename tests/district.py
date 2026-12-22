"""Exercise the phone renderer, including real WebGL picks and frame counts."""

from testbase import base, launch, route, sync_playwright


def serve(r):
    if r.request.url == base:
        r.fulfill(
            content_type="text/html",
            body="""<!doctype html><meta charset="utf-8"><title>District tests</title>
            <link rel="stylesheet" href="./style.css">
            <div id="app"><canvas id="map"></canvas><div id="labels"></div></div>""",
        )
    else:
        route(r)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 420, "height": 844},
        has_touch=True,
        service_workers="block",
        device_scale_factor=1,
    )
    context.route("**/*", serve)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on(
        "console", lambda msg: errors.append(msg.text) if msg.type == "error" else None
    )
    page.goto(base)
    result = page.evaluate("""async()=>{
      const {createView}=await import('./view.js')
      const {catalogue}=await import('./models.js')
      const {createWorld, largeWorldIndex}=await import('./world.js')
      const map=new Map(catalogue.map(d=>[d.id,d])), get=id=>map.get(id)
      const w=createWorld(largeWorldIndex)
      const check=(ok,msg)=>{ if(!ok) throw new Error(msg) }
      const canvas=document.querySelector('#map')
      const view=createView(canvas,()=>{},()=>{})
      const opts={grid:.27,quality:'auto',cut:true,names:true,reducedMotion:true,cells:[],markers:[]}
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const draw=async()=>{
        const start=await tick()
        while((await tick())-start<36){}
        return view.stats()
      }
      const hit=(item,height=0,ground=false)=>{
        const at=view.project(item,height)
        return view.hit(at.x,at.y,ground)
      }
      check(new Set(w.items.map(i=>[i.x,i.z].join())).size>=5000,'occupied squares')
      view.show(w,get,{...opts})
      view.home()
      const begin=await draw()
      check(begin.tiles===10000 && begin.batched>=5000,'dense batches')
      check(begin.individual+begin.batched===w.items.length,'all placeables represented')
      check(begin.visible>10 && begin.visible<begin.batched/3,'frustum rejection')
      check(begin.calls>0 && begin.calls<200,'village draw calls')
      const pc=w.items.find(i=>i.role==='pc')
      check(hit(pc,.65)?.item?.id===pc.id,'individual miniature hit')
      check(hit(pc,0,true)?.cell?.x===pc.x,'ground-only hit')
      view.home(true)
      const above=await draw()
      check(above.visible>=5000 && above.detail<above.visible/3,'distant model detail')
      check(above.calls<250 && above.triangles<600000,'overview draw budget')
      for(const tile of w.cells.filter(c=>[-50,49].includes(c.x)&&[-50,49].includes(c.z))){
        const at=view.project(tile)
        check(at.visible && at.x>0 && at.x<420 && at.y>0 && at.y<844,'all four corners in portrait view')
        check(hit(tile,0,true)?.cell?.id===tile.id,'ground hit '+tile.id)
      }
      const oak=w.items.find(i=>i.asset==='oak')
      check(hit(oak,1)?.item?.id===oak.id,'precise hit on a distant instance')
      const underOak=w.cells.find(c=>c.x===oak.x && c.z===oak.z)
      view.mark({activePick:{...underOak,cellId:underOak.id,face:'top'}})
      check(hit(underOak)?.cell?.id===underOak.id,'active square cuts intervening scenery')
      view.mark({activePick:null})
      check(hit(oak,1)?.item?.id===oak.id,'clearing the local pin restores scenery')
      const beforeResize=view.snap()
      canvas.style.width='844px'; canvas.style.height='420px'
      await draw()
      check(view.snap().pos[1] < beforeResize.pos[1]*.7,'overview reframed in landscape')
      canvas.style.width=''; canvas.style.height=''
      await draw()
      check(Math.abs(view.snap().pos[1]-beforeResize.pos[1])<1,'portrait fit restored')
      view.mark({highlights:['object']})
      const highlighted=await draw()
      check(highlighted.calls<=above.calls+3,'one batched layer for thousands of highlights')
      view.home()
      view.look(oak,10)
      view.mark({selected:oak.id,activePick:{...oak,itemId:oak.id},footprint:[oak,{...oak,x:oak.x-1,conflict:true}]})
      const close=await draw()
      check(close.detail>0 && close.visible<begin.visible,'close detail')
      check(hit(oak,.8)?.item?.id===oak.id,'selected object protected from cutaway')
      check(document.querySelectorAll('#labels span').length<=48,'bounded labels')
      const before=JSON.stringify(oak)
      const moved={...oak,x:oak.x+1,rot:90}
      view.transform(oak.id,moved)
      check(hit(moved,.8)?.item?.id===oak.id,'instant drag feedback')
      check(JSON.stringify(oak)===before,'preview leaves authored state intact')
      const updated={...w,rev:w.rev+1,items:w.items.map(i=>i===oak?{...moved,scale:.8}:i)}
      view.show(updated,get,{...opts,selected:oak.id})
      check(hit(moved,.8)?.item?.id===oak.id,'after rebuilding instance table')
      view.clear()
      check(!view.hit(210,422) && !document.querySelector('#labels span'),'no world available in lobby')
      check(view.stats().batched===0 && view.stats().tiles===0 && view.stats().visible===0,'old scene released')
      const floor={id:'floor',x:0,z:0,base:-1,y:0,mat:'grass',openBottom:true}
      const roof={...floor,id:'roof',base:2.75,y:3,mat:'stone',openBottom:false}
      const small={...w,id:'small',cells:[floor,roof],items:[]}
      view.show(small,get,{...opts,cut:false})
      view.home(true)
      check(hit(floor)?.cell?.id===roof.id,'roof blocks floor')
      view.mark({cut:true,activePick:{...floor,cellId:floor.id,face:'top'}})
      check(hit(floor)?.cell?.id===floor.id,'active surface reveals underlying layer')
      view.mark({cut:false})
      check(hit(floor)?.cell?.id===roof.id,'restored roof')
      const empty=await draw()
      check(empty.batched===0 && empty.individual===0 && empty.appearances===0,'old instances discarded')
      return {village:begin,overview:above,near:close}
    }""")
    assert not errors, errors
    print(
        "PASS · phone-sized 3D renderer, highlights, picking and layered cutaway",
        result,
    )
    browser.close()
