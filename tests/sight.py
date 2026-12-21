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
        for(let i=0;i<arenas.length;i++){
            const w=createWorld(i)
            check(w.items.every(p=>get(p.asset)), 'Unknown model in '+w.name)
            check(w.cells.every(c=>get(c.mat)&&(!c.liquid||get(c.liquid))), 'Unknown surface in '+w.name)
        }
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
        return 'PASS · '+arenas.length+' arenas, occlusion, senses, privacy and '+plan.rows.length+' designs'
    }""")
    )
    browser.close()
