"""The camera section works with regular and instanced walls, including picking."""
from testbase import base, launch, route, sync_playwright
from pathlib import Path
import os

def serve(request):
    if request.request.url==base:
        return request.fulfill(content_type="text/html",body="""<!doctype html><title>Section</title>
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <link rel="stylesheet" href="./style.css">
        <div id="app"><canvas id="map"></canvas><div id="labels"></div></div>""")
    route(request)

with sync_playwright() as pw:
    browser=launch(pw)
    c=browser.new_context(viewport={"width":540,"height":650},has_touch=True,device_scale_factor=1,service_workers="block")
    c.route("**/*",serve)
    p=c.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(e.stack))
    p.on("console",lambda msg: errors.append(msg.text) if msg.type=="error" else None)
    p.goto(base)
    js=p.evaluate
    js("""async()=>{
      const {catalogue}=await import('./models.js')
      const {sectionPolicy,sectionMesh}=await import('./section.js')
      const {cutDefaults,strata}=await import('./strata.js')
      const {centreFocus}=await import('./tunnel.js')
      const {createWorld}=await import('./world.js')
      const {createView}=await import('./view.js')
      const {buildTerrain}=await import('./terrain.js')
      const T=await import('./vendor/three.js')
      const ok=(a,msg)=>{if(!a)throw Error(msg)}
      const defs=new Map(catalogue.map(i=>[i.id,i])),get=id=>defs.get(id)
      const scene=new T.Scene()
      const graphics=sectionMesh(scene)
      const floor={id:'a',x:0,z:0,base:-1,y:0,mat:'stone'}
      const wall={...floor,id:'b',z:2,y:2.5,cutCap:true,cutFloor:0}
      const rear={...wall,id:'c',z:-2}
      const remote={...wall,id:'d',x:11}
      const sloped={...floor,id:'s',x:1,corners:[.5,.5,0,0]}
      const world={id:'floor',sun:1,ambient:1,cells:[floor,sloped,wall,rear,remote],items:[]}
      const terrain=buildTerrain(world,get)
      const hidden=terrain.children.find(m=>m.userData.terrain).userData.occluded
      const snapshot=JSON.stringify(world)
      function check(x,y,z,wallHeight='low',section='camera'){
        const eye={x,y,z}
        graphics.start()
        const plane=sectionPolicy(floor,eye,0,4,{wallHeight,section},graphics)
        terrain.userData.setFocus(floor,4,eye,new Set(),{surface:false,protect:.08,section:plane})
        graphics.finish()
      }
      check(0,5,9)
      ok(hidden.has(wall)&&!hidden.has(rear)&&!hidden.has(remote),'Only the camera-facing wall is lowered')
      const readHeight=()=>{
        const matrix=new T.Matrix4()
        const mesh=scene.children[0]
        mesh.getMatrixAt(0,matrix)
        return matrix.elements[13]+matrix.elements[5]*.5
      }
      ok(Math.abs(readHeight()-.25)<1e-4,'Low section retains a quarter-grid border')
      check(0,5,9,'foundation')
      ok(Math.abs(readHeight()-.08)<1e-4,'Foundation height')
      check(0,5,9,'reduced')
      ok(Math.abs(readHeight()-1)<1e-4,'Reduced height')
      check(0,5,9,'full')
      ok(hidden.size===0,'Preserve full walls')
      check(0,5,9,'low','full')
      ok(hidden.has(remote),'Vertical half-plane reaches distant foreground')
      check(0,5,-9)
      ok(hidden.has(rear)&&!hidden.has(wall),'Rotating the camera restores the opposite wall')
      check(0,10,.1)
      ok(!hidden.size,'Overhead preserves the boundaries')
      ok(snapshot===JSON.stringify(world),'Section is view-only')
      const cam=new T.PerspectiveCamera(45,1,.1,250)
      cam.position.set(0,9,8)
      const target=new T.Vector3(0,4.5,4)
      cam.lookAt(target)
      cam.updateMatrixWorld()
      const hit=centreFocus(strata(world),{target},cam,cutDefaults,null,800,800).focus
      ok(Math.abs(hit.z)<.05&&Math.abs(hit.y)<.05,'Camera detects floor beyond the target plane')
      cam.position.set(1,6,.1)
      target.set(1,.25,0)
      cam.lookAt(target)
      cam.updateMatrixWorld()
      const slope=centreFocus(strata(world),{target},cam,cutDefaults,null,800,800).focus
      ok(Math.abs(slope.y-.25)<.01,'Camera can focus a ramp')
      const w=createWorld(1,15)
      const item=(id,asset,x,z,extra={})=>({id,asset,role:'object',x,y:0,z,rot:0,scale:1,...extra})
      w.items=[item('door','door',0,2),item('open','door',1,2,{open:true}),item('window','window',-1,2),item('hero','knight',0,0,{role:'pc'})]
      for(const z of [2,-2]){
        for(let x=-3;x<=3;x++)if(z===-2||Math.abs(x)>1)w.items.push(item('w'+x+z,'stone-wall',x,z))
      }
      for(const row of w.cells)if(Math.abs(row.x)===4||Math.abs(row.z)===4){
        Object.assign(row,{cutCap:true,y:2.5,cutFloor:0,mat:'stone'})
      }
      const view=createView(document.querySelector('#map'),()=>{},()=>{})
      const take=(x,y,z)=>{
        const pt=view.project({x,y,z})
        return view.hit(pt.x,pt.y)?.item?.id
      }
      window.sectionQA={
        draw:(many,quality)=>{
          const opts={...cutDefaults,grid:.35,quality,cut:true,cutMode:'above',floor:0,wallHeight:'low',section:'camera',cells:[],markers:[],activePick:{x:0,y:0,z:0,cellId:'focus'},reducedMotion:true}
          const items=w.items.slice()
          if(many)for(let n=0;n<321;n++)items.push(item('c'+n,'crate',130+n,0))
          view.show({...w,items},get,opts)
          view.setCam({pos:[0,6,12],at:[0,0,0]})
          ok(take(0,1,2)!=='door','Hidden arch cannot receive an accidental tap')
          ok(take(0,.2,2)==='door','The lowered doorway remains interactive')
          ok(take(1,.2,2)!=='open','Open leaf leaves a gap')
          ok(take(-1,.2,2)==='window','Window sill remains interactive')
          ok(take(0,1,-2)==='w0-2','Rear wall stays intact')
          view.mark({cut:false})
          ok(take(0,1,2)==='door','Original door restored when cutaway switches off')
          view.mark({cut:true})
        }, view, get, createWorld
      }
    }""")
    for lots,q in [(False,'low'),(True,'ultra'),(False,'balanced')]:
        js(f"sectionQA.draw({'true' if lots else 'false'},'{q}')")
        p.wait_for_timeout(450)
        if os.getenv("SHOTS"):
            p.screenshot(path=os.path.join(os.getenv("SHOTS"),"section-"+q+".png"))
    assert not errors,errors
    print("PASS · Rays, perspective wall section, floor borders, door leaves, batched scenes and live hit testing")
    browser.close()
