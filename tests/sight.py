"""Run line of sight and private layer checks using the actual browser modules."""

from testbase import base, launch, route, sync_playwright


def serve(request):
    if request.request.url == base:
        request.fulfill(
            content_type="text/html",
            body="<!doctype html><title>TableVeil vision</title>",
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
        const { catalogue } = await import('./models.js')
        const { createWorld, sightWorld, arenas } = await import('./world.js')
        const { Registry } = await import('./registry.js')
        const reg = new Registry(catalogue)
        await reg.ready
        const get = (id, rev) => reg.get(id, rev)
        const check = (ok, name) => { if (!ok) throw new Error(name) }
        for(let i=0;i<arenas.length;i++)for(const size of [9,13,17,21,25,33]){
            const w=createWorld(i,size)
            check(w.id&&w.cells.length,'Empty world '+w.name)
            check(w.items.every(p=>get(p.asset)), 'Unknown model in '+w.name)
            check(w.cells.every(c=>get(c.mat)&&(!c.liquid||get(c.liquid))), 'Unknown surface in '+w.name)
        }
        const {joinedFaces,rectangle,strokeTiles}=await import('./map-tools.js')
        const tile=(x,z,y=0,more={})=>({x,z,y,id:[x,z,y].join('_'),...more})
        const field=[tile(0,0),tile(1,0),tile(2,1),tile(1,1,1),tile(1,0,3,{base:2.75})]
        check(joinedFaces(field,field[0]).length===2,'Edge connectivity and elevation')
        const slope=[0,1,2].map(x=>tile(x,0,x/2,{corners:[0,.5,.5,0]}))
        slope.push(tile(3,0,1.5,{corners:[0,.5,.3,0]}))
        check(joinedFaces(slope,slope[0]).length===3,'Connected ramp and bent face')
        const walls=[tile(0,0,2),tile(1,0,2),tile(1,1,2),tile(2,0,2)]
        check(joinedFaces(walls,walls[0],'s').length===1,'Covered wall segment')
        check(joinedFaces(walls,walls[0],'n').length===3,'Exposed wall segments')
        check(rectangle(field,field[0],field[1]).length===2,'Avoid upper floor in box')
        const stripe=Array.from({length:9},(_,x)=>tile(x,0,0))
        const stroke=strokeTiles(stripe.concat(tile(4,0,3)),0,2)
        stroke.sample(stripe[0]);stroke.sample(stripe[8]);stroke.sample(stripe[0])
        check(stroke.covered.size===5&&stroke.covered.has('4_0_0'),'Sparse and retraced stroke')
        const w = createWorld(1,17)
        function add(asset, z, extra={}) {
            const item={asset,x:0,y:0,z,id:asset,scale:1,rot:0,role:'object',...extra}
            w.items.push(item)
            return item
        }
        const hero=add('knight',-3,{role:'pc'})
        const door=add('door',0)
        const target=add('wolf',3,{role:'monster'})
        const trap=add('trap',-2,{private:true})
        const sees=(t,focus='party')=>sightWorld(w,get,focus).items.some(i=>i.id===t.id)
        check(!sees(target),'Closed door')
        door.open=true
        check(sees(target),'Open door')
        target.invisible=true
        check(!sees(target),'Invisible monster')
        hero.sight='true'
        check(sees(target)&&!sees(trap),'True sight and private trap')
        hero.sight='normal'
        target.invisible=false
        w.ambient=w.sun=0
        const lamp=add('lantern',0,{range:2})
        check(!sees(target),'Darkness')
        hero.sight='low'
        check(sees(target),'Low light range')
        lamp.on=false
        check(!sees(target),'Light switch')
        const ranger=add('ranger',-4,{role:'pc',sight:'true'})
        check(sees(target,ranger.id)&&!sees(target),'Party intersection')
        const pack=await reg.export(catalogue.map(d=>d.id))
        const plan=await reg.inspect(pack)
        check(!plan.errors.length && plan.rows.length===catalogue.length &&
              plan.rows.every(r=>r.status==='unchanged'),'Design pack round trip')
        return 'PASS · '+arenas.length+' arenas × 6 sizes, topology, brushes, occlusion, senses, privacy and '+plan.rows.length+' designs'
    }""")
    )
    browser.close()
