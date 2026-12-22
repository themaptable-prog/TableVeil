"""Check that published terrain/structure selections pass the real co-DM permission and volume rules."""
from testbase import base, launch, route, sync_playwright


def serve(request):
    if request.request.url==base:
        request.fulfill(content_type="text/html",body="<!doctype html><title>Shared buildings</title>")
    else:
        route(request)


with sync_playwright() as pw:
    browser=launch(pw)
    context=browser.new_context(service_workers="block")
    context.route("**/*", serve)
    page=context.new_page()
    page.goto(base)
    print(page.evaluate("""async()=>{
    const [{Registry},{catalogue},{createWorld,difference,copy,inverse,patch},{Session},{applyLandscape,scatterPresets},{plans}]=await Promise.all(
        ['registry','models','world','sync','landscape','plans'].map(x=>import('./'+x+'.js')))
    const reg=new Registry(catalogue);await reg.ready
    let world
    const session=new Session(reg,{world:()=>world})
    const seat={id:'Builder',role:'dm',caps:{build:true,move:true,publish:true}}
    const result=[]
    for(const tool of ['river','lake','road','tunnel','cave','dungeon','scatter','raise','town',...plans.map(a=>a.id)]){
       world=createWorld(1,33)
       const next=copy(world)
       const plan=plans.find(a=>a.id===tool)
       const p={tool:plan?'building':tool,plan:plan?.id,shape:plan?'stamp':tool==='town'?'area':'path',points:plan?[{x:0,z:0}]:[{x:-12,z:-12},{x:12,z:12}],width:4,seed:12,replace:true,feature:'f'+crypto.randomUUID(),flow:.7,lights:true,entrance:true,clarity:.6,district:'town',...(tool==='scatter'?scatterPresets[0]:{})}
       applyLandscape(next,p,(id,rev)=>reg.get(id,rev))
       const edits=difference(world,next)
       session.cache.set(seat.id,{world:copy(world),keys:new Set()})
       const checked=session.check(seat,edits)
       if(!checked)throw Error('Cannot publish '+tool+' ('+edits.length+' edits)')
       world=patch(world,checked)
       session.cache.set(seat.id,{world:copy(world),keys:new Set()})
       if(!session.check(seat,inverse(checked),true))throw Error('Cannot reverse '+tool)
       result.push(tool)
    }
    return 'PASS · Co-DM publishing and undo for '+result.length+' tools and building plans.'
    }"""))
    browser.close()
