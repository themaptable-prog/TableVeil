"""Sparse actor lookup and co-DM directory updates on a million-square board."""

from testbase import base, launch, route, sync_playwright


def serve(req):
    if req.request.url == base:
        req.fulfill(
            content_type="text/html",
            body="<!doctype html><title>Atlas directory tests</title><body></body>",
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
          const check=(ok,msg)=>{if(!ok)throw Error(msg)}
          const {createAtlas,atlasPatch,atlasWindow,atlasEditCopy,packAtlas,unpackAtlas,atlasRoster}=await import('./atlas.js')
          const {copy,sightWorld,inverse}=await import('./world.js')
          const {Registry}=await import('./registry.js')
          const {catalogue}=await import('./models.js')
          const {Session}=await import('./sync.js')
          const registry=new Registry(catalogue), guestRegistry=new Registry(catalogue)
          await Promise.all([registry.ready,guestRegistry.ready])
          const get=(id,rev)=>registry.get(id,rev)
          let w=createAtlas(1000)
          const listed=(world,id)=>atlasRoster(world).find(i=>i.id===id)
          const byName=(world,name)=>atlasRoster(world).find(i=>i.name===name)
          const pc=byName(w,'Bryn'), horse=byName(w,'Sorrel')
          check(w.items.length<6000&&atlasRoster(w).length===3&&pc.role==='pc'&&horse.role==='npc','Generated actors')
          check(atlasRoster(createAtlas(1000,true)).length===0,'Blank world has no generated actors')
          const edit=(old,next)=>({bucket:'items',id:(next||old).id,old,next})
          const apply=(...edits)=>{
            const next=atlasPatch(w,edits)
            check(next,'Atlas patch conflict')
            next.rev=w.rev+1; w=next
          }
          const far={...horse,x:377,z:-328,name:'Distant mare',note:'Private diary'}
          const f={...far,id:'f',asset:'wolf',role:'monster',invisible:true,name:'Fen',weapon:'sword',group:'paint:secret'}
          const ghost={...f,id:'secret',name:'Secret guest',hidden:true}
          const trap={...f,id:'private',name:'Private figure',private:true}
          const ops=[edit(horse,far),edit(null,f),edit(null,ghost),edit(null,trap)]
          apply(...ops)
          check(!w.items.some(i=>i.id===horse.id)&&listed(w,horse.id).x===377,'Sparse replacement of original NPC')
          check(atlasRoster(w).length===6&&listed(w,'secret').hidden&&listed(w,'private').private,'Host-only rows')
          check(atlasRoster(packAtlas(w)).length===6,'No generated window needed for roster')
          const loaded=unpackAtlas(copy(packAtlas(w)))
          check(listed(loaded,'f').invisible&&atlasRoster(loaded).length===6,'Storage roundtrip')
          const local=atlasWindow(w,377,-328)
          const draft=atlasEditCopy(local)
          draft.items=draft.items.filter(i=>i.id!=='f'&&i.id!==horse.id)
          draft.items.push({...f,id:'draft'})
          const rows=atlasRoster(draft,local)
          check(rows.some(i=>i.id==='draft')&&!rows.some(i=>i.id==='f'||i.id===horse.id),'Draft deletion and addition')
          check(atlasRoster(local).length===6&&listed(local,'f'),'Discarded draft left no changes')
          const restored=atlasPatch(w,inverse(ops))
          check(atlasRoster(restored).length===3&&listed(restored,horse.id).name==='Sorrel','Restoring default NPC')
          const purged=atlasPatch(restored,[edit(horse,null)])
          check(!listed(purged,horse.id)&&atlasRoster(purged).length===2,'Tombstone suppresses generated actor')
          const noParty=atlasPatch(w,atlasRoster(w).filter(i=>i.role==='pc').map(i=>edit(i,null)))
          const emptyWindow=atlasWindow(noParty,-400,400)
          check(atlasRoster(emptyWindow).length===4,'Public party optional')
          check(!emptyWindow.items.some(i=>i.id==='f'),'Offscreen monster not materialised')

          // Observe the wire values themselves as well as the received scene.
          const dm={id:'D',name:'DM',role:'dm',caps:{build:true,move:true,publish:true}}
          const player={id:'P',name:'Player',role:'player',pc:pc.id}
          const table={id:'T',name:'TV',role:'table'}
          const host=new Session(registry,{world:()=>w}),guest=new Session(guestRegistry)
          guest.link.me=copy(dm)
          const packets=new Map()
          host.link.send=(id,packet)=>{
            const data=JSON.parse(JSON.stringify(packet))
            packets.set(id,data)
            if(id===dm.id)guest.receive(data)
            return true
          }
          for(const seat of [dm,player,table])host.push(seat,true)
          const initial=packets.get(dm.id).world
          check(!('atlas' in initial)&&!('seed' in initial)&&initial.roster.length===2,'Only public remote actors sent')
          check(initial.roster.every(i=>Object.keys(i).every(k=>['id','role','name','asset','pin','invisible','x','y','z'].includes(k))),'Allowlisted summaries')
          const publicText=JSON.stringify(initial)
          for(const key of ['Private diary','Secret guest','Private figure','paint:secret'])check(!publicText.includes(key),'Private field '+key)
          check(listed(guest.remote,'f')?.invisible&&!guest.remote.items.some(i=>i.id==='f'),'Summary without remote geometry')
          for(const seat of [player,table]){
            const data=packets.get(seat.id), serialized=JSON.stringify(data)
            check(!('roster' in data.world)&&!('zone' in data.world)&&!serialized.includes('Distant mare')&&!serialized.includes('Fen'),'Seat filtering '+seat.role)
          }
          for(const focus of [pc.id,'party','unknown']){
            const constrained=sightWorld(guest.remote,get,focus)
            check(!('roster' in constrained)&&!listed(constrained,'f'),'No directory retained in '+focus+' sight')
          }
          const near={...f,x:7,z:0,name:'On the board'}
          apply(edit(f,near));host.push(dm)
          check(packets.get(dm.id).roster.remove.includes('f'),'Dropped offscreen summary on entry')
          check(listed(guest.remote,'f').x===7&&atlasRoster(guest.remote).filter(i=>i.id==='f').length===1,'Entering region created one row')
          const distant={...f,name:'Wanderer',x:-408,z:319}
          apply(edit(near,distant));host.push(dm)
          check(packets.get(dm.id).roster.rows.length===1&&listed(guest.remote,'f').name==='Wanderer','Eviction kept lookup')
          const shifted={...distant,z:346,name:'North ridge',role:'npc'}
          apply(edit(distant,shifted));host.push(dm)
          const packet=packets.get(dm.id)
          check(!packet.world&&packet.ops.length===0&&packet.roster.rows.length===1,'Changed only one public directory row')
          check(listed(guest.remote,'f').z===346&&listed(guest.remote,'f').role==='npc','Cross-region updates')
          const muted={...shifted,note:'Changed private note'}
          apply(edit(shifted,muted));host.push(dm)
          check(!packets.get(dm.id).roster,'Private changes stay off the wire')
          const hidden={...muted,hidden:true}
          apply(edit(muted,hidden));host.push(dm)
          check(!listed(guest.remote,'f')&&listed(w,'f').hidden,'Hidden removed from guest directory')
          apply(edit(hidden,shifted));host.push(dm)
          dm.zone={x:shifted.x,z:shifted.z};host.push(dm,true)
          check(guest.remote.items.some(i=>i.id==='f')&&!guest.remote.roster.some(i=>i.id==='f'),'Requested region loaded the full actor')
          check(atlasRoster(guest.remote).filter(i=>i.id==='f').length===1&&w.atlas.x===0,'Independent DM location and no duplicates')
          return 'PASS · Sparse roster, generated NPCs, drafts, private fields, role filtering, live changes and regional travel.'
        }""")
        )
    finally:
        browser.close()
