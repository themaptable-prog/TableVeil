"""Exercise the complete million-square atlas without materialising it all at once."""

from testbase import base, launch, route, sync_playwright


def serve(req):
    if req.request.url == base:
        req.fulfill(
            content_type="text/html",
            body="<!doctype html><title>Atlas tests</title><body></body>",
        )
    else:
        route(req)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, has_touch=True, service_workers="block"
    )
    context.route("**/*", serve)
    page = context.new_page()
    page.goto(base)
    try:
        print(
            page.evaluate("""async()=>{
          const assert=(test,label)=>{if(!test)throw Error(label)}
          const {createWorld,inverse,difference,validBounds}=await import('./world.js')
          const {zipSync,unzipSync}=await import('./vendor/fflate.js')
          const {Registry}=await import('./registry.js')
          const {catalogue}=await import('./models.js')
          const {fitFootprint,footprintIndex}=await import('./footprints.js')
          const {createAtlas,sampleAtlas,atlasRect,atlasWindow,atlasPatch,atlasEditCopy,atlasStored,verifyAtlas,atlasDependencies}=await import('./atlas.js')
          const {saveWorld,loadWorlds,loadWorld,previousWorld,exportWorld,importWorld,deleteWorld,assetImpact}=await import('./storage.js')
          const reg=new Registry(catalogue);await reg.ready
          const get=(id,rev)=>reg.get(id,rev)
          const old=createWorld(1,10,'Old world')
          const scope='TableVeil.worlds.1:/TableVeil/'
          const request=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})
          const init=indexedDB.open(scope,1)
          init.onupgradeneeded=()=>init.result.createObjectStore('worlds',{keyPath:'id'})
          const legacy=await request(init)
          await request(legacy.transaction('worlds','readwrite').objectStore('worlds').put({id:old.id,time:2,world:old}))
          legacy.close()
          const first=(await loadWorlds(true))[0]
          assert(first.name==='Old world'&&first.cells.length===100,'Legacy index migration')
          const w=createAtlas()
          assert(w.atlas.size===1000&&w.cells.length===96*96&&w.items.length<6000,'Bounded initial window')
          assert(w.items.filter(q=>q.role==='pc').length===2,'PCs loaded')
          const idx=footprintIndex(w,get)
          const issues=w.items.filter(i=>!fitFootprint(w,i,get,idx).ok)
          assert(!issues.length,'Unexpected overlaps '+JSON.stringify(issues.slice(0,3)))
          const referenced=new Set(atlasDependencies(w.atlas))
          assert([...referenced].every(id=>get(id)),'Missing definition')
          let placements=0,cells=0,wet=0
          const heights=new Set()
          for(let z=-500;z<500;z+=32){
            const part=atlasRect(w,-500,z,499,z+31)
            const spots=new Set()
            for(const i of part.items){
              assert(i.z>=z&&i.z<z+32&&i.x>=-500&&i.x<500,'Item out of bounds')
              assert(referenced.has(i.asset),'Unlisted generated asset '+i.asset)
              spots.add(i.z*1000+i.x)
            }
            assert(spots.size===part.items.length,'Overlapping anchors in strip')
            placements+=part.items.length;cells+=part.cells.length
            for(const c of part.cells){
              assert(referenced.has(c.mat)&&validBounds(c),'Invalid terrain '+c.mat)
              heights.add(c.y)
              if(c.liquid)wet++
            }
          }
          assert(cells===1000000&&placements===520000&&wet>5000&&heights.size>40,'Full atlas totals')
          const small=createAtlas(250,true)
          assert(small.items.length===0&&small.atlas.cells===62500,'Blank smaller atlas')
          assert(verifyAtlas(w.atlas)&&verifyAtlas(small.atlas),'Invalid recipe')
          const prior=atlasRect(w,410,310,477,382)
          const edited=atlasEditCopy(prior)
          for(const c of edited.cells)c.mat='metal'
          edited.items=edited.items.filter(i=>i.x<450)
          const ops=difference(prior,edited)
          const updated=atlasPatch(w,ops)
          assert(updated&&w.atlas!==updated.atlas&&updated.cells.length===w.cells.length,'Remote update')
          assert(sampleAtlas(updated,432,332).mat==='metal'&&sampleAtlas(w,432,332).mat!=='metal','Overview changed')
          assert(!atlasPatch(updated,ops),'Repeated conflicting operation accepted')
          const remote=atlasWindow(updated,432,332)
          assert(remote.cells.length<18000&&remote.items.some(i=>i.role==='pc'),'Remote neighbourhood')
          assert(remote.items.every(i=>i.x<450||i.z<310||i.z>382||i.x>477),'Cleared forest reappeared')
          const restored=atlasPatch(remote,inverse(ops))
          assert(!Object.keys(restored.atlas.regions).length&&restored.atlas.items===w.atlas.items,'Offscreen undo')
          const from=w.items.find(i=>i.feature==='wild')
          const next={...from,x:371,z:-449,y:8,baseWidth:.125,baseDepth:.25,private:true}
          const placed={...next,id:'custom5555',x:379,asset:'crate'}
          const crate=await reg.save({...get('crate'),name:'Remote crate'},{fork:true})
          await reg.save({...crate,name:'Updated crate'})
          const pinned={...placed,id:'custom5556',asset:crate.id,pin:1,x:382}
          const links=[
            {bucket:'items',id:from.id,old:from,next},
            {bucket:'items',id:placed.id,old:null,next:placed},
            {bucket:'items',id:pinned.id,old:null,next:pinned}
          ]
          const shifted=atlasPatch(w,links)
          assert(!shifted.items.some(i=>i.id===from.id)&&verifyAtlas(shifted.atlas),'Source not suppressed')
          assert(atlasStored(shifted.atlas,'items',from.id).x===371,'Item lookup after travel')
          const around=atlasWindow(shifted,371,-449)
          assert(around.items.some(i=>i.id===placed.id)&&around.items.filter(i=>i.id===from.id).length===1,'Destination missing')
          assert(verifyAtlas(atlasPatch(around,inverse(links)).atlas),'Move reversal')
          const forced=atlasPatch(around,[{bucket:'items',id:from.id,old:from,next:null}],true)
          assert(!atlasStored(forced.atlas,'items',from.id)&&forced.atlas.items===around.atlas.items-1&&verifyAtlas(forced.atlas),'Stale forced delete')
          await saveWorld(shifted)
          const slot=await loadWorld(shifted.id)
          assert(slot.atlas.items===520002&&slot.cells.length===w.cells.length,'Stored atlas counts')
          const db=await request(indexedDB.open(scope,2))
          const count=async()=>await request(db.transaction('regions').objectStore('regions').count())
          assert(await count()===Object.keys(slot.atlas.regions).length,'Database retained empty regions')
          const cell=slot.cells[2]
          const painted=atlasPatch(slot,[{bucket:'cells',id:cell.id,old:cell,next:{...cell,mat:'runes'}}])
          painted.rev++
          await saveWorld(painted)
          assert((await previousWorld(painted.id)).rev===1,'Previous save lost')
          assert(await count()===Object.keys(slot.atlas.regions).length+1,'Unchanged regions rewritten')
          await saveWorld(small)
          const list=await loadWorlds(true)
          assert(!list[0].summary&&list[1].summary&&list[1].items.length===520002&&list[1].cells.length===1000000,'Lightweight index')
          assert(assetImpact(list[1],'crate')>0,'Offscreen asset omitted from index')
          const blob=await exportWorld(painted,reg)
          assert(blob.size<2000000,'Generated landscape inflated backup')
          const files=unzipSync(new Uint8Array(await blob.arrayBuffer()))
          const key=Object.keys(files).find(s=>s.startsWith('regions/'))
          assert(key,'Missing region archive')
          files[key][0]^=1
          let rejected=false
          try{ await importWorld(new Blob([zipSync(files)]),reg) }catch(e){ rejected=/integrity/.test(e.message) }
          assert(rejected,'Corrupt region accepted')
          const imported=await importWorld(blob,reg)
          assert(imported.id!==painted.id&&verifyAtlas(imported.atlas)&&sampleAtlas(imported,cell.x,cell.z).mat==='runes','Private backup')
          assert(atlasStored(imported.atlas,'items',placed.id).baseWidth===.125,'Tiny base lost')
          const oldCrate=atlasStored(imported.atlas,'items',pinned.id)
          assert(get(oldCrate.asset,oldCrate.pin).name==='Remote crate','Lost pinned offscreen model revision')
          assert(get(crate.id).name==='Updated crate','Rolled back current revision')
          await deleteWorld(painted.id)
          assert(await count()===0,'Orphaned regions after deletion')
          assert(!await loadWorld(painted.id),'Deleted world reappeared')
          db.close();reg.close()
          return {cells,placements,wet,heights:heights.size,remoteActions:ops.length,archiveBytes:blob.size}
        }""")
        )
        print(
            "PASS · Atlas generation, editing, migration, sparse restore and cross-region live undo."
        )
    finally:
        browser.close()
