"""Enterable plans, local transformations, protected lots and the mill encounter."""

from testbase import base, launch, route, sync_playwright


def serve(r):
    if r.request.url == base:
        r.fulfill(
            content_type="text/html",
            body="<!doctype html><title>Enterable plan tests</title>",
        )
    else:
        route(r)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(service_workers="block")
    context.route("**/*", serve)
    page = context.new_page()
    page.goto(base)
    print(
        page.evaluate("""async()=>{
      const {catalogue}=await import('./models.js')
      const {createWorld,validBounds,sightWorld,difference,patch,inverse}=await import('./world.js')
      const {Registry}=await import('./registry.js')
      const {exportWorld,importWorld}=await import('./storage.js')
      const {CoverLayers}=await import('./covers.js')
      const {footprint,baseSize}=await import('./footprints.js')
      const {verticalSpan}=await import('./depth.js')
      const {rayTest}=await import('./volume.js')
      const {plans,stampPlan,stampTown,capturePlan,decodePlan,encodePlan}=await import('./plans.js')
      const {floodedMill}=await import('./mission.js')
      const defs=new Map(catalogue.map(d=>[d.id,d]))
      const get=id=>defs.get(id)
      const check=(ok,msg)=>{if(!ok) throw Error(msg)}
      const rect=(x,z=x)=>[{x:-x,z:-z},{x,z}]
      const blank=(size=17)=>createWorld(1,size)
      const verify=w=>{
        let columns=new Map(),ids=new Set()
        for(const c of w.cells){
          check(!ids.has(c.id)&&get(c.mat)&&validBounds(c),'Invalid block '+c.id)
          check(Object.values(c.faces||{}).every(id=>get(id)),'Unknown material '+c.id)
          if(c.liquid)check(get(c.liquid)&&c.level>c.y,'Liquid '+c.id)
          const k=c.x+','+c.z
          let v=columns.get(k)
          if(!v)columns.set(k,v=[])
          v.push([c.base,Math.max(c.y+Math.max(...(c.corners||[0])),c.level??-Infinity)])
          ids.add(c.id)
        }
        for(const [k,v] of columns){
          v.sort((a,b)=>a[0]-b[0])
          for(let i=1;i<v.length;i++)check(v[i-1][1]<=v[i][0]+1e-6,'Overlapping blocks '+k)
        }
        for(const i of w.items){
          check(!ids.has(i.id)&&get(i.asset)&&Number.isFinite(i.y),'Invalid model '+i.id)
          ids.add(i.id)
        }
      }
      check(plans.length>=22,'Missing presets')
      for(const plan of plans){
        const w=blank()
        const r=stampPlan(w,{plan:plan.id,seed:14},get)
        check(r.buildings===1&&r.placed>0,plan.id+' '+r.message)
        verify(w)
        const door=w.items.find(i=>i.name?.endsWith(' door'))
        check(door&&door.open===false&&door.cover==='wall','Missing door '+plan.id)
        const covers=new CoverLayers(get)
        const floor=w.cells.find(c=>c.cover==='floor'&&c.storey===0)
        const interior=covers.draw(w,floor)
        check(!interior.cells.some(c=>c.storey>0||['roof','ceiling'].includes(c.cover)),'Cutaway '+plan.id)
        check(interior.items.includes(door),'Entry hidden '+plan.id)
        const stairs=w.cells.filter(c=>c.cover==='stairs')
        check(stairs.length===3*(plan.storeys-1),'Stairs '+plan.id)
        for(const t of stairs){
          check(!w.cells.some(c=>c.x===t.x&&c.z===t.z&&c.storey===t.storey+1&&c.cover==='floor'),'Sealed stair '+plan.id)
        }
        if(plan.profile==='vault')check(w.cells.filter(c=>c.cover==='ceiling').every(c=>c.faces.top==='grass'),'Buried surface')
        const copy=capturePlan(w,{points:rect((plan.width-1)/2,(plan.depth-1)/2),name:plan.name})
        const imported=decodePlan(encodePlan(copy))
        const restored=blank()
        const p=stampPlan(restored,{plan:imported,rot:90,mirror:true},get)
        check(p.buildings===1&&p.changed===r.changed&&p.placed===r.placed&&p.placed===imported.items.length,'Plan restore '+plan.id)
        verify(restored)
        for(const finish of ['shell','damaged']){
          const changed=blank()
          const q=stampPlan(changed,{plan:plan.id,rot:270,mirror:true,finish},get)
          check(q.buildings===1&&(finish==='shell'?q.placed<r.placed:changed.items.some(i=>i.asset==='rubble')),plan.id+' '+finish)
          verify(changed)
          if(finish==='shell')check(!changed.items.some(i=>i.cover==='furnishing'),'Shell '+plan.id)
        }
      }
      const house=blank()
      stampPlan(house,{plan:'cottage'},get)
      const line=()=>rayTest(house.cells,house.items,get,baseSize)({x:0,z:4,y:1},{x:0,z:1,y:1})
      check(!line(),'Closed door leaks')
      house.items.find(i=>i.asset==='door').open=true
      check(line(),'Open door blocks')
      const hidden={asset:'chest',x:0,y:0,z:0,name:'spoiler',id:'secret',private:true}
      house.items.push(hidden,{...hidden,private:false,id:'guest',asset:'knight',role:'pc'},{...hidden,private:false,id:'trap',role:'trap'})
      house.items[0].notes='spoiler'
      const clip=capturePlan(house,{points:rect(2)})
      check(!encodePlan(clip).includes('spoiler'),'Private plan export')
      let failures=0
      for(const invalid of [{...clip,cells:[...clip.cells,clip.cells[0]]},{...clip,items:[{...clip.items[0],x:NaN}]},{...clip,id:'__proto__'}]){
        try{decodePlan(invalid)}catch{failures++}
      }
      check(failures===3,'Malformed import')
      const crowded=blank()
      crowded.items.push({id:'wide',role:'pc',asset:'reef-dragon-ancient',x:5,z:0,y:0,scale:1})
      const before=structuredClone(crowded)
      const denied=stampPlan(crowded,{plan:'cottage',replace:true},get)
      check(!denied.buildings&&!difference(crowded,before).length,'Building clipped a wide actor')
      const totals=[]
      for(const district of ['village','town','city','fortress']){
        const w=blank(41),pristine=structuredClone(w)
        const r=stampTown(w,{district,lights:true,points:rect(18),rot:90,seed:2},get)
        check(r.buildings>3&&w.cells.some(c=>c.feature&&!c.building),'Street lots '+district)
        verify(w)
        const undo=patch(w,inverse(difference(pristine,w)))
        check(undo&&!difference(pristine,undo).length,'Town undo '+district)
        totals.push(r.buildings)
      }
      const w=floodedMill(get)
      verify(w)
      const wyrm=w.items.find(i=>i.asset==='reef-dragon-ancient')
      const pc=w.items.find(i=>i.role==='pc')
      const cat=w.items.find(i=>i.asset==='kitten')
      check(w.items.filter(i=>i.role==='pc').length===2&&cat.storey===1,'Missing party or cat')
      check(footprint(wyrm,get).tiles.length===64&&footprint(cat,get).width<=.5,'Creature sizes')
      const s=verticalSpan(wyrm,w)
      check(s.liquid&&s.bed<wyrm.y&&s.surface>wyrm.y+5&&s.ceiling>s.surface,'Cavern depth')
      const covers=new CoverLayers(get)
      const cut=covers.draw(w,wyrm)
      check(cut.items.includes(wyrm)&&!cut.cells.some(c=>c.cover==='ceiling'),'Dragon cutaway')
      const seen=sightWorld(w,get)
      check(!seen.items.find(i=>i.id===wyrm.id)&&!seen.cells.find(c=>c.id===s.cell.id),'Dragon visible from outside')
      const reg=new Registry(catalogue)
      await reg.ready
      const packed=await exportWorld(w,reg)
      const restored=await importWorld(packed,reg)
      check(restored.items.length===w.items.length&&restored.cells.length===w.cells.length,'Mill archive round-trip')
      Object.assign(pc,{x:10,z:-9,y:-10,sight:'true',pose:'swim'})
      check(sightWorld(w,get,pc.id).items.some(i=>i.id===wyrm.id),'Dragon hidden in lair')
      return {presets:plans.length,lots:totals,blocks:w.cells.length,pieces:w.items.length,archiveBytes:packed.size}
    }""")
    )
    browser.close()
