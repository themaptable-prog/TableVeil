"""Check the public brush engine on small worlds and remote atlas rectangles."""

from testbase import base, launch, route, sync_playwright


def serve(request):
    if request.request.url == base:
        request.fulfill(
            content_type="text/html", body="<!doctype html><title>Brush tests</title>"
        )
    else:
        route(request)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(service_workers="block")
    context.route("**/*", serve)
    page = context.new_page()
    page.goto(base)
    print(
        page.evaluate("""async () => {
        const {catalogue}=await import('./models.js')
        const {createWorld, difference, patch, inverse, ground, lowerBound, upperBound, validBounds, surfacePath}=await import('./world.js')
        const {applyLandscape, landscapeMask, landscapeProfile, landscapeBounds, scatterPresets}=await import('./landscape.js')
        const {createAtlas, atlasRect, atlasEditCopy, atlasPatch, sampleAtlas}=await import('./atlas.js')
        const {footprint}=await import('./footprints.js')
        const defs=new Map(catalogue.map(d=>[d.id,d]))
        const get=id=>defs.get(id)
        const check=(ok,msg)=>{if(!ok)throw new Error(msg)}
        const blank=()=>createWorld(1,33)
        const point=(x,z)=>({x,z})
        const row=[point(-13,0),point(13,0)]
        const area=[point(-10,-10),point(10,10)]
        const build=(w,tool,extra={})=>applyLandscape(w,{tool,shape:'path',width:3,points:row,seed:34,...extra},get)
        const verify=w=>{
          const columns=new Map()
          const ids=new Set()
          for (const c of w.cells){
            check(!ids.has(c.id),'Repeated cell ID '+c.id)
            check(get(c.mat)&&validBounds(c)&&(!c.liquid||get(c.liquid)),'Invalid cell '+JSON.stringify(c))
            ids.add(c.id)
            const k=c.x+','+c.z
            let arr=columns.get(k)
            if(!arr)columns.set(k,arr=[])
            for(const other of arr)check(upperBound(c)<=lowerBound(other)||upperBound(other)<=lowerBound(c),'Overlapping cells at '+k)
            arr.push(c)
          }
          for(const i of w.items){
            check(!ids.has(i.id)&&get(i.asset)&&Number.isFinite(i.y),'Invalid generated item '+i.id)
            ids.add(i.id)
          }
        }
        const roundTrip=(w,next)=>{
          const ops=difference(w,next)
          const edited=patch(w,ops)
          check(ops.length>0&&edited&&!difference(edited,next).length,'Patch round trip')
          const undo=patch(edited,inverse(ops))
          check(undo&&!difference(w,undo).length,'Undo round trip')
          verify(next)
        }
        const polygon=landscapeMask({shape:'area',points:[point(-5,-5),point(5,-5),point(5,5),point(0,0),point(-5,5)]})
        check(polygon(0,-4)&&polygon(-5,5)&&!polygon(0,4)&&!polygon(7,4),'Concave polygon and boundary')
        const rect=landscapeMask({shape:'area',points:area,width:4})
        check(rect(10,-10)&&rect(10,10)&&!rect(11,10),'Rectangle endpoints')
        const one=landscapeMask({points:[point(1,1)],width:1})
        check(one(1,1)&&!one(2,1),'One-square brush')

        const even=landscapeMask({shape:'path',width:4,points:row})
        check([-3,-2,-1,0,1,2,3].filter(z=>even(0,z)).length===4,'Even-width street')
        const diagonal=landscapeMask({shape:'path',width:1,points:[point(-8,-8),point(8,8)]})
        for(let j=-8;j<8;j++)check(diagonal(j,j)&&(diagonal(j,j+1)||diagonal(j+1,j)),'Continuous diagonal channel')
        const dry=blank(), w=structuredClone(dry)
        build(w,'river',{width:5,depth:3,flow:1.8,feature:'channel'})
        check(ground(w,0,0).liquid==='water'&&ground(w,0,0).speed===1.8,'Flowing river')
        check(ground(w,0,0).y<ground(w,0,2).y&&['sand','gravel'].includes(ground(w,0,3).mat),'Bed and shore')
        check(ground(w,0,6).mat==='grass','Shore did not overrun')
        const water=structuredClone(ground(w,0,0))
        const road=build(w,'road',{points:[point(0,-14),point(0,14)],lights:true,kerbs:true,feature:'causeway'})
        check(road.crossings>0&&road.placed>0&&ground(w,0,0).cover==='bridge','Bridge and lanterns')
        check(ground(w,1,9).y>ground(w,0,9).y,'Raised kerb')
        check(JSON.stringify(water)===JSON.stringify(w.cells.find(c=>c.id===water.id)),'Bridge preserved original water')
        roundTrip(dry,w)
        const hills=blank()
        build(hills,'ridge',{points:[point(-5,0),point(0,1)],strength:5,width:8})
        const peak=ground(hills,0,1).y
        check(peak>2&&ground(hills,0,7).y===0,'Local ridge')
        const river={tool:'river',shape:'path',width:3,points:[point(-12,5),point(-3,4),point(4,-1),point(11,-6)]}
        const samples=landscapeProfile(hills,river)
        check(samples.every((v,i)=>!i||v.level<=samples[i-1].level),'Downstream flow')
        applyLandscape(hills,river,get)
        check(new Set(hills.cells.filter(c=>c.liquid).map(c=>c.flow)).size>3,'Bend orientation')
        verify(hills)
        const mound=blank()
        ground(mound,0,0).y=12
        const small=structuredClone(mound),large=structuredClone(mound)
        build(small,'smooth',{shape:'area',points:area,strength:1})
        build(large,'smooth',{shape:'area',points:area,strength:8})
        check(ground(large,0,0).y<ground(small,0,0).y&&ground(large,2,0).y>0,'Larger blur kernel')
        const cut=blank()
        for(const tool of ['raise','smooth','erode','terrace','flatten','lower','valley']){
          const old=structuredClone(cut)
          build(cut,tool,{width:7,strength:tool==='raise'?3:1,y:3,shape:'brush',points:[point(0,0)]})
          roundTrip(old,cut)
        }
        for(const tool of ['tunnel','dungeon','cave']){
          const below=blank(), before=structuredClone(below)
          const stats=build(below,tool,{width:3,depth:4,height:2.5,lights:true,feature:'underground',roughness:0})
          const cap=ground(below,0,0), floor=ground(below,0,0,-4)
          check(cap.cover==='ceiling'&&cap.group==='underground_roof'&&cap.y===0,'Ceiling with original surface')
          check(floor.y===-4&&cap.base-floor.y>=2.5&&stats.placed>0,'Clearance and lights')
          check(surfacePath(below,{x:-13,y:0,z:0},floor)?.length>9,'Connected entrance ramp')
          if(tool==='dungeon')check(below.cells.some(c=>Math.abs(c.z)>1&&c.feature==='underground'),'Wider dungeon chambers')
          const capped=structuredClone(cap)
          build(below,'paint',{mat:'granite',target:'level',level:-4})
          check(floor.mat==='granite'&&JSON.stringify(cap)===JSON.stringify(capped),'Edit under a roof')
          roundTrip(before,below)
        }

        const sealed=blank()
        build(sealed,'tunnel',{openTop:true,entrance:false})
        check(ground(sealed,0,0).y===-4&&sealed.cells.some(c=>c.openTop&&c.cover==='ceiling'),'Unbounded cave ceilings')
        build(sealed,'protect',{target:'between',lower:-5,upper:-3})
        check(ground(sealed,0,0).protected&&!sealed.cells.find(c=>c.openTop&&c.x===0&&c.z===0).protected,'Range-limited protection')
        verify(sealed)
        const sky=blank()
        sky.items.push({id:'flying',asset:'knight',role:'pc',x:0,z:0,y:3,anchorMode:'fixed',scale:1,rot:0})
        build(sky,'raise',{strength:5})
        check(ground(sky,0,0).y===0&&ground(sky,1,0).y===5,'Protected airborne character')
        const safe=blank()
        safe.items.push({asset:'knight',role:'pc',id:'hero',x:-1,y:0,z:0,rot:0,scale:1},
            {asset:'chest',id:'secret',private:true,role:'object',x:-4,y:0,z:0,rot:0,scale:1},
            {asset:'boulder',id:'rock',role:'object',x:6,y:0,z:0,rot:0,scale:1})
        build(safe,'protect',{points:[point(2,0)],width:1})
        build(safe,'river',{replace:true,width:5})
        check([-1,-4,2,6].every(x=>!ground(safe,x,0).liquid)&&ground(safe,0,0).liquid,'PC, private, protected and manual scenery')
        check(footprint(safe.items[2],get).tiles.every(c=>!ground(safe,c.x,c.z).liquid),'Multi-square base')
        build(safe,'unprotect',{points:[point(2,0)],width:1})
        build(safe,'paint',{mat:'wood',width:1})
        check(ground(safe,2,0).mat==='wood','Release mask')
        verify(safe)

        for(const preset of scatterPresets)check(preset.mix.every(v=>get(v.id)&&v.weight>0),'Unknown scatter design in '+preset.name)
        const woods=blank(),again=structuredClone(woods)
        const opts={...scatterPresets[0],shape:'area',points:area,spacing:2,feature:'woods'}
        build(woods,'scatter',opts)
        build(again,'scatter',opts)
        check(woods.items.length>=30&&!difference(woods,again).length,'Reproducible weighted mix')
        check(woods.items.every((a,j)=>woods.items.slice(j+1).every(b=>Math.hypot(a.x-b.x,a.z-b.z)>=2)),'Spacing')
        const kept=woods.items[0]
        kept.protected=true
        const saved=JSON.stringify(kept)
        build(woods,'scatter',{...opts,seed:395})
        check(difference(again,woods).length>12&&woods.items.includes(kept)&&JSON.stringify(kept)===saved,'Reroll with a protected piece')
        for(const season of ['spring','summer','autumn','winter']){
          build(woods,'season',{shape:'area',points:area,season})
          verify(woods)
        }
        build(woods,'erase',{shape:'area',points:area,eraseFeature:'woods'})
        check(woods.items.length===1&&woods.items[0]===kept,'Clear generated pieces except protected')
        const grove=blank()
        const shrub={id:'natural',x:1,z:0,y:0,rot:0,scale:1,asset:'oak',feature:'wild',role:'object'}
        grove.items.push(shrub)
        build(grove,'road',{replace:false,feature:'pg'})
        check(ground(grove,1,0).mat==='grass'&&grove.items.includes(shrub),'Keep existing wilderness')
        build(grove,'road',{replace:true,feature:'pg'})
        check(ground(grove,1,0).mat!=='grass'&&!grove.items.includes(shrub),'Remove generated wilderness')
        const reef=blank()
        build(reef,'lake',{shape:'area',points:area,depth:3,clarity:.73,flow:.35})
        check(ground(reef,0,0).clarity===.73&&ground(reef,0,0).speed===.35,'Lake clarity and ripples')
        build(reef,'scatter',{...scatterPresets.find(p=>p.id==='reef'),shape:'area',points:area})
        check(reef.items.length>40&&reef.items.every(i=>i.anchorMode==='bed'&&i.y===ground(reef,i.x,i.z).y),'Reef anchored underwater')
        verify(reef)

        const home=blank(), beforeHome=structuredClone(home)
        const plan=build(home,'building',{points:[point(0,0)],shape:'stamp',plan:'inn',feature:'tavern',finish:'furnished',rot:90})
        check(plan.buildings===1&&plan.placed>0&&home.items.some(i=>i.asset==='door'),'Enterable building stamp')
        roundTrip(beforeHome,home)
        const town=blank(), beforeTown=structuredClone(town)
        const district=build(town,'town',{points:[point(-15,-15),point(15,15)],shape:'area',district:'city',finish:'furnished',seed:883,spacing:2})
        check(district.buildings>3&&district.placed>12,'Settlement routing')
        roundTrip(beforeTown,town)
        const worker=new Worker('./world-worker.js',{type:'module'})
        const drawn=blank(), preview=structuredClone(drawn)
        const brush={tool:'river',shape:'path',width:5,depth:2,clarity:.81,seed:451,points:row}
        const workerResult=await new Promise((resolve,reject)=>{
          worker.onmessage=e=>e.data.error?reject(new Error(e.data.error)):resolve(e.data)
          worker.onerror=e=>reject(new Error(e.message))
          worker.postMessage({id:1,kind:'preview',w:drawn,b:landscapeBounds(brush),p:brush,defs:Object.fromEntries(defs)})
        })
        worker.terminate()
        applyLandscape(preview,brush,get)
        const fromWorker=patch(drawn,workerResult.ops)
        check(workerResult.profile?.length>20&&fromWorker&&!difference(preview,fromWorker).length,'Worker preview matches direct execution')

        const atlas=createAtlas(1000,true)
        const params={tool:'river',points:[point(241,-273),point(276,-285),point(365,-259)],width:7,shape:'path'}
        const {x0,z0,x1,z1}=landscapeBounds(params)
        const orig=atlasRect(atlas,x0,z0,x1,z1), next=atlasEditCopy(orig)
        applyLandscape(next,params,get)
        const edits=difference(orig,next)
        const committed=atlasPatch(atlas,edits)
        check(edits.length>700&&sampleAtlas(committed,276,-285).liquid==='water','Remote atlas commit')
        const undone=atlasPatch(committed,inverse(edits))
        check(undone&&!sampleAtlas(undone,276,-285).liquid&&!Object.keys(undone.atlas.regions).length,'Undo remote edits')
        return {buildings:district.buildings,remoteCells:edits.length,woods:again.items.length,reef:reef.items.length,lanterns:road.placed}
      }""")
    )
    browser.close()
