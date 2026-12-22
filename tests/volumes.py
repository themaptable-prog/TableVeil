"""Test vertical spans, independently traversable floors, a large live edit and private saves."""

from testbase import base, launch, route, sync_playwright


def serve(request):
    if request.request.url == base:
        request.fulfill(
            content_type="text/html",
            body="<!doctype html><title>TableVeil block checks</title><body></body>",
        )
    else:
        route(request)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(service_workers="block")
    context.route("**/*", serve)
    page = context.new_page()
    page.goto(base)
    try:
        print(
            page.evaluate("""async () => {
          const {createWorld,largeWorldIndex,arenas,lowerBound,upperBound,supportingSurface,validBounds,ground,floor,surfacePath,sightWorld,difference,patch,copy,inverse}=await import('./world.js')
          const {saveWorld,loadWorlds,previousWorld,exportWorld,importWorld}=await import('./storage.js')
          const {Registry}=await import('./registry.js')
          const {catalogue}=await import('./models.js')
          const {rayTest}=await import('./volume.js')
          const {fitFootprint,footprintIndex}=await import('./footprints.js')
          const reg=new Registry(catalogue); await reg.ready
          const get=(id,rev)=>reg.get(id,rev)
          const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
          const tile=(x,y,z,extra={})=>({id:'c'+[x,y,z].join('_'),x,y,z,mat:'stone',...extra})
          const low=tile(0,-2,0,{openBottom:true,base:-3})
          const high=tile(0,6,0,{openTop:true,base:4})
          const deck=tile(0,1,0,{base:.75})
          assert(lowerBound(low)===-Infinity&&upperBound(high)===Infinity&&upperBound(deck)===1,'Open and closed bounds')
          assert(supportingSurface(high)===null,'Infinite block has no ceiling cap to stand on')
          assert([high,low,deck].every(validBounds),'Valid spans refused')
          assert(!validBounds({...deck,base:2})&&!validBounds({...deck,openTop:'yes'})&&!validBounds({...high,liquid:'water'})&&!validBounds({...deck,base:NaN}),'Invalid spans accepted')
          const room={...createWorld(1,9),cells:[low,deck,high]}
          assert(ground(room,0,0)===deck&&floor(room,0,0,-2)===-2&&floor(room,0,0,1)===1,'Pick a supporting layer')
          const sealed={cells:[deck,{...high,base:1}]}
          assert(!ground(sealed,0,0)&&!surfacePath(sealed,deck,deck),'Sealed cap used as floor')
          const ray=rayTest(room.cells,[],get)
          const passes=y=>ray({x:-2,y,z:0},{x:2,y,z:0})
          assert(!passes(-300)&&passes(-1)&&!passes(.9)&&passes(2)&&!passes(500),'Stacked ray clipping')
          const slab=tile(0,1.845,0,{base:1.844})
          assert(!rayTest([slab],[],get)({x:-3,z:0,y:1},{x:3,z:0,y:2.68}),'Sub-step slab leaked sight')
          const ramp=tile(0,0,0,{corners:[0,1,1,0]})
          assert(Math.abs(upperBound(ramp,.2,0)-.7)<.001,'Sloped upper limit')
          assert(!rayTest([ramp],[],get)({x:-1,y:.8,z:0},{x:1,y:.8,z:0}),'Ramp occlusion')
          const pathWorld={cells:[]}
          for(let x=-3;x<=3;x++)pathWorld.cells.push(tile(x,0,0),tile(x,2,0,{base:1.9}),tile(x,7,0,{base:5,openTop:true}))
          for(const y of [0,2]){
            const path=surfacePath(pathWorld,{x:-3,y,z:0},{x:3,y,z:0})
            assert(path.length===7&&path.every(p=>p.y===y),'Crossed between decks')
          }
          assert(!surfacePath(pathWorld,{x:0,y:0,z:0},{x:0,y:2,z:0}),'No vertical teleport through slab')
          const hero={id:'hero',x:-3,y:0,z:0,asset:'ranger',sight:'true',scale:1,role:'pc'}
          const monster={id:'wolf',x:3,y:2,z:0,asset:'wolf',scale:1,role:'monster'}
          const arena={...createWorld(1,9),items:[hero,monster]}
          const visible=()=>sightWorld(arena,get).items.includes(monster)
          assert(visible(),'Unobstructed target hidden')
          arena.cells.push(slab)
          assert(!visible(),'Thin deck did not block the monster')
          arena.cells.pop()
          arena.cells.push({...high,base:0})
          assert(!visible(),'Infinite wall did not block the monster')
          arena.cells.pop()
          arena.cells.push({...high,base:3})
          assert(visible(),'Sight blocked below an overhead solid')
          const overhead=arena.cells.at(-1)
          assert(sightWorld(arena,get).cells.includes(overhead),'Visible ceiling missing')
          overhead.private=true
          assert(!sightWorld(arena,get).cells.includes(overhead),'Private ceiling leaked')
          const screen={id:'screen',asset:'door',x:0,y:0,z:1,rot:90,scale:1.5}
          arena.items.push(screen)
          assert(visible(),'A narrow door blocked a parallel line of sight')
          screen.baseWidth=3
          assert(!visible(),'The extended door failed to block sight')
          screen.rot=0
          assert(visible(),'Rotating the door failed to restore sight')
          assert(createWorld(1,10).cells.length===100&&createWorld(1,40,undefined,25).cells.length===1000,'Even and rectangular boards')
          const valley=createWorld(largeWorldIndex)
          assert(valley.cells.length===10000&&new Set(valley.cells.map(c=>c.y)).size>=10,'Large map height and count')
          assert(new Set(valley.items.map(i=>i.x+','+i.z)).size>=5000,'Large map occupancy')
          assert(valley.items.every(i=>ground(valley,i.x,i.z)&&get(i.asset)),'An unsupported placement')
          const occupied=footprintIndex(valley,get)
          assert(valley.items.every(i=>fitFootprint(valley,i,get,occupied).ok),'Conflicting bases in the large scene')
          assert(valley.cells.every(c=>get(c.mat)&&validBounds(c)),'An invalid terrain definition')
          const distant=surfacePath(valley,valley.items[0],valley.cells.at(-1))
          assert(distant?.length>=90,'No path from village to edge')
          const projection=sightWorld(valley,get)
          assert(projection.cells.length>10&&projection.cells.length<valley.cells.length,'Large scene sight')
          const before=copy(valley)
          before.items[0].baseWidth=2
          before.items[0].baseDepth=3
          before.cells[0].openBottom=true
          before.cells[1].faces={n:'brick'}
          before.cells[2].corners=[0,.25,.25,0]
          before.cells[3].openTop=true
          const after=copy(before)
          after.items[0].x=-1
          after.cells[1].faces.n='stone'
          after.cells[2].corners[1]=.75
          const changes=difference(before,after)
          assert(changes.length===3&&before.cells[2].corners[1]===.25,'Editing a clone changed the source')
          const changed=patch(before,changes)
          assert(changed.items[0].x===-1,'Movement did not apply')
          assert(JSON.stringify(patch(changed,inverse(changes)))===JSON.stringify(before),'Undo failed')
          await saveWorld(before)
          const saved=(await loadWorlds())[0]
          assert(saved.items.length===before.items.length&&saved.cells.length===10000&&saved.cells[0].openBottom,'Local save lost data')
          after.rev++
          await saveWorld(after)
          assert(JSON.stringify(await previousWorld(before.id))===JSON.stringify(before),'Previous local revision was lost')
          for (const broken of [{...room,cells:[{...deck,base:4}]},{...room,items:[{...hero,baseWidth:33}]}]){
            let refused=false
            try { await exportWorld(broken,reg) } catch { refused=true }
            assert(refused,'Invalid backup accepted')
          }
          const file=await exportWorld(before,reg)
          const restored=await importWorld(file,reg)
          assert(restored.id!==before.id&&JSON.stringify(restored.items)===JSON.stringify(before.items)&&JSON.stringify(restored.cells)===JSON.stringify(before.cells),'Private backup differs')
          reg.close()
          return 'PASS · Vertical visibility, independent paths, '+valley.cells.length+' squares, '+valley.items.length+' placements, '+changes.length+' live edits reversed, '+file.size+' byte backup'
        }""")
        )
    finally:
        browser.close()
