"""Real WebGL, host projection and private local depth controls on a phone."""
from testbase import base,root,route,sync_playwright,launch,load

def serve(r):
    if r.request.url==base+'app.js':
        return r.fulfill(content_type='text/javascript',body=(root/'app.js').read_text()+"""
window.cutQA={view,get world(){return rendered},get shown(){return shown},get level(){return viewFloor},act,lookAtPiece,get,refresh,opts, setWorld}
""")
    route(r)

with sync_playwright() as pw:
    b=launch(pw)
    ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=.55,is_mobile=True,has_touch=True,service_workers='block')
    ctx.route('**/*',serve)
    p=load(ctx)
    p.set_default_timeout(30000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(e.stack))
    js=p.evaluate
    p.wait_for_selector('.home-detail')
    p.select_option('.home-detail select','ultra')
    p.tap('.deep-demo')
    p.wait_for_selector('#hud .worldname')
    js("""async()=>{
      const {sightWorld}=await import('./world.js')
      const {strata,layerStops,sliceWorld,cutDefaults}=await import('./strata.js')
      const {centreFocus,actorOpacity}=await import('./tunnel.js')
      const T=await import('./vendor/three.js')
      const check=(b,m)=>{if(!b)throw Error(m)}
      const p={role:'pc',asset:'knight',id:'pc',x:0,y:0,z:0,sight:'true'}
      const floor={id:'main',x:0,z:0,y:0,base:-4,mat:'stone',faces:{top:'grass',bottom:'secret'}}
      const deck={id:'deck',x:0,z:0,y:4,base:3,mat:'secret',faces:{bottom:'stone',top:'secret'},group:'secret',storey:99}
      const monster={...p,id:'m',asset:'wolf',role:'monster',y:4}
      const w={id:'test',cells:[floor,deck,{...floor,id:'lower',y:-9,base:-10}],items:[p,monster],sun:1,ambient:1}
      const safe=sightWorld(w,cutQA.get,p.id)
      check(safe.cells.length===2&&!JSON.stringify(safe).includes('secret'),'Concealed backs and storeys')
      check(safe.items.length===1&&!sightWorld(w,cutQA.get,p.id,monster),'No higher floor target')
      check(!sightWorld(w,cutQA.get,p.id,null,'monsters').items.length,'No higher floor directory')
      const stack=strata(w)
      check(stack.find(p)?.roof===deck&&stack.find(monster)?.c===deck,'Floor under an actor')
      check(layerStops(w,p,'local',4).length===3,'Three vertical spaces')
      const opts={mode:'slice',scope:'world',height:-2}
      const cut=sliceWorld(w,p,opts)
      check(cut.cells.length===2&&cut.cells[0].cutCap&&cut.cells[0].y===-2&&floor.y===0,'Partial solid cap preserves world')
      const solo=sliceWorld(w,p,{...opts,mode:'layer',height:0})
      check(solo.cells.length===1&&solo.cells[0]===floor&&solo.items.length===1,'Isolate with support')
      const camera=new T.PerspectiveCamera(40,.5,.1,250)
      camera.position.set(0,18,.1);camera.lookAt(0,0,0);camera.updateMatrixWorld()
      const nav={target:new T.Vector3(0,0,0)}
      check(centreFocus(stack,nav,camera,cutDefaults,null,800,400).focus.y===0,'Detect central space below another layer')
      const model={position:new T.Vector3(0,0,2),scale:{y:1},userData:{localBounds:new T.Box3(new T.Vector3(-.5,0,-.5),new T.Vector3(.5,2,.5))}}
      const ray=new T.Raycaster(new T.Vector3(0,1,5),new T.Vector3(0,0,-1),0,5)
      check(Math.abs(actorOpacity(model,ray,true,cutDefaults)-.15)<1e-5,'Foreground opacity floor')
      model.position.z=-2
      check(actorOpacity(model,ray,false,cutDefaults)===1,'No fade behind focus')
    }""")
    js('cutQA.lookAtPiece(cutQA.world.items.find(i=>i.id==="dm-guardian"))')
    p.locator('#hud .layer-key').click(button='right')
    p.tap('[data-a="depth:advanced"]')
    p.tap('[data-a="depth:slice"]')
    assert js('cutQA.level===-4'),js('cutQA.level')
    p.select_option('[data-f=cutScope]','world')
    p.tap('[data-a="depth:done"]')
    rail=p.locator('.cut-depth')
    assert rail.is_visible()
    rail.locator('[data-a=upperfloor]').tap()
    assert js('cutQA.level > -4')
    rail.locator('[data-a=lowerfloor]').tap()
    assert js('cutQA.level === -4')
    p.locator('#hud .layer-key').click(button='right')
    p.tap('[data-a="depth:advanced"]')
    p.tap('[data-a="depth:layer"]')
    assert js('cutQA.view.stats().tiles<cutQA.world.cells.length')
    p.tap('[data-a="depth:auto"]')
    p.tap('#panel [data-a=close]')
    assert not rail.is_visible() and js('cutQA.level===null')
    p.tap('[data-a="mode:Play"]')
    p.locator('#hud .layer-key').click(button='right')
    p.tap('[data-a="depth:advanced"]')
    assert p.locator('[data-a="depth:slice"]').count()==0
    assert not errors,errors
    b.close()
    print('PASS · Private faces, actor opacity, layer isolation, deep focus and phone depth controls')
