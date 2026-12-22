"""Check the same bounded, overlapping-in-plan surfaces with WebGL and raycasts.

The final scene exercises terrain geometry and picking over 10,000 squares.
"""

from testbase import base, launch, route, sync_playwright


def serve(r):
    if r.request.url == base:
        r.fulfill(
            content_type="text/html", body="<!doctype html><title>Block tests</title>"
        )
    else:
        route(r)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(service_workers="block")
    context.route("**/*", serve)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on(
        "console",
        lambda message: errors.append(message.text)
        if message.type == "error"
        else None,
    )
    page.goto(base)
    result = page.evaluate("""async()=>{
        const T=await import('./vendor/three.js')
        const {buildTerrain,terrainHit}=await import('./terrain.js')
        const {joinedFaces,rectangle,strokeTiles}=await import('./map-tools.js')
        const {createWorld,largeWorldIndex}=await import('./world.js')
        const check=(ok,msg)=>{if(!ok)throw new Error(msg)}
        const cell=(id,x,base,y,more={})=>({id,x,z:0,y,base,mat:'blue',...more})
        const floor=cell('floor',0,-1,0,{openBottom:true})
        const slab=cell('slab',0,1.75,2,{mat:'red'})
        const roof=cell('roof',0,4,5,{openTop:true,mat:'green'})
        const barrier=cell('barrier',4,-1,4.25)
        const distant=cell('distant',-4,-1,4.25)
        const walls=cell('shaft',7,-1,5,{openTop:true,openBottom:true})
        const cells=[floor,slab,roof,barrier,distant,walls]
        const snapshot=JSON.stringify(cells)
        const defs={red:'#ff2323',blue:'#2556ff',green:'#22ff33'}
        const terrain=buildTerrain({cells,items:[],weather:'clear'},id=>({shape:'plain',color:defs[id]}),{quality:'low',grid:0})
        const V=(...xyz)=>new T.Vector3(...xyz)
        const pick=(o,d,g=terrain)=>new T.Raycaster(V(...o),V(...d).normalize()).intersectObject(g,true).map(terrainHit).filter(Boolean)
        const top=(x=0)=>pick([x,12,.07],[0,-1,0])
        check(!top().some(v=>v.cell===floor&&v.face==='bottom'),'No false bottom cap')
        check(!top().some(v=>v.cell===roof&&v.face==='top'),'No false top cap')
        check(!top(7).length,'Shaft has no end caps')
        check(pick([6,10,0],[1,0,0])[0]?.cell===walls,'Shaft wall above reference')
        check(pick([6,-7,0],[1,0,0])[0]?.cell===walls,'Shaft wall below reference')
        const bottom=pick([.1,.125,.13],[0,1,0])[0]
        check(bottom?.cell===slab&&bottom.face==='bottom'&&bottom.y===1.75,'True underside height')
        check(pick([-2,1.9,0],[1,0,0])[0]?.y===1.9,'True wall height')
        check(!pick([-1,.9,-.15],[1,0,0]).some(v=>v.cell===slab||v.cell===roof||v.cell===floor),'Air gap remains empty')
        const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.05,50)
        scene.add(terrain,new T.AmbientLight(0xffffff,2))
        cam.position.set(0,12,0);cam.up.set(0,0,-1);cam.lookAt(0,0,0)
        const gl=new T.WebGLRenderer({preserveDrawingBuffer:true})
        gl.setSize(128,128);const ctx=gl.getContext()
        function pixel(){
          gl.render(scene,cam)
          const b=new Uint8Array(4)
          ctx.readPixels(64,64,1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,b)
          check(!ctx.getError(),'GPU rendering error')
          return b
        }
        const set=terrain.userData.setFocus
        let pixel0=pixel()
        check(pixel0[1]>pixel0[2]&&top()[0].cell===roof,'Upper layer present')
        set({...floor,cellId:'floor'},2.1,cam.position)
        let pixel1=pixel()
        check(pixel1[2]>pixel1[1]&&top()[0].cell===floor,'Cutaway exposes floor for drawing and picking')
        set({...slab,cellId:'slab'},2.1,cam.position)
        let pixel2=pixel()
        check(pixel2[0]>pixel2[2]&&top()[0].cell===slab,'Active layer can change')
        set({...floor,cellId:'floor'},2.1,V(0,1,0))
        check(top().some(v=>v.cell===slab)&&top().some(v=>v.cell===roof),'Camera below roof preserves it')
        set({...floor,cellId:'floor'},2.1,V(8,6,0))
        check(!top(4).length&&top(-4)[0]?.cell===distant,'Only the camera side opens')
        set(null)
        check(top(4)[0]?.cell===barrier&&top()[0]?.cell===roof,'Cutaway toggle restores all layers')
        check([...pixel0].join()===[...pixel()].join(),'Drawn geometry restored')
        check(snapshot===JSON.stringify(cells),'Camera left world unchanged')
        const field=[floor,roof,cell('floorB',1,-1,0),cell('ceilingB',1,4,5,{openTop:true}),cell('ceilingC',2,4,5,{openTop:true})]
        check(joinedFaces(field,floor).length===2,'Joined top surfaces')
        check(joinedFaces(field,roof,'bottom').length===3,'Joined ceiling surfaces')
        check(rectangle(field,roof,field.at(-1),'bottom').length===3,'Choose the underside layer')
        const stroke=strokeTiles(field,2,1,'square')
        stroke.sample(floor)
        check(stroke.covered.size===2,'Floor brush skips open-topped volumes')
        const w=createWorld(largeWorldIndex)
        check(w.cells.length===10000,'Stress scene terrain size')
        const g=buildTerrain(w,()=>null,{quality:'low'})
        const groups=g.children.filter(o=>o.userData.terrain)
        check(groups.length>4&&groups.length<=100,'Terrain split for culling')
        for(let n=0;n<250;n++){
          const c=w.cells[(n*637)%w.cells.length]
          const hits=pick([c.x+.1,64,c.z+.05],[0,-1,0],g)
          check(hits.some(h=>h.cell.id===c.id&&h.face==='top'),'Missed chunked terrain '+c.id)
        }
        return [groups.length,w.cells.length,w.items.length]
    }""")
    assert not errors, errors
    print(
        "PASS · Visible layers, open ends, ceiling and floor selection, camera cutaway, ray hits and",
        result,
        "[batches, squares, pieces]",
    )
    browser.close()
