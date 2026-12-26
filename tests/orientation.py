"""Verify world lighting, local orientation aids and seat-filtered bearings."""
from testbase import base, launch, route, root, sync_playwright

def serve(request):
    if request.request.url != base + 'app.js':
        return route(request)
    request.fulfill(content_type='text/javascript', body=(root/'app.js').read_text() + """
window.orientationQA = {act, openSheet, view, get world(){return rendered}, get options(){return opts},
 setup() {
   const w=createWorld(1,15)
   const floor=w.cells.find(c=>c.x===2&&c.z===0)
   w.cells.push({...floor,id:'caveRoof',base:2,y:3})
   Object.assign(w.cells.find(c=>c.x===-2&&c.z===0),{liquid:'water',level:2})
   w.items=[{id:'hero-test',asset:'knight',name:'Iris',role:'pc',x:6,y:0,z:3,rot:0,scale:1},
     {id:'wolf-test',asset:'wolf',name:'Wolf',role:'monster',x:-6,y:0,z:3,rot:0,scale:1}]
   setWorld(w)
   switchMode('Move')
 },
 select(id) { selected=id; activePick=null; view.mark(markOpts()) },
 release(){selected=null;activePick=null;view.mark(markOpts())}
}
""")

with sync_playwright() as pw:
    b=launch(pw)
    context=b.new_context(viewport={'width':820,'height':630}, has_touch=True, service_workers='block')
    context.add_init_script("localStorage.setItem('tableveil.prefs', JSON.stringify({opts:{quality:'low',reducedMotion:true}}))")
    context.route('**/*',serve)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.goto(base)
    page.locator('#lobby [data-a="continue"]').tap()
    page.evaluate('orientationQA.setup()')
    page.wait_for_function("map.dataset.environment==='day'")
    page.evaluate("orientationQA.openSheet('light')")
    page.locator('[data-a=night]').tap()
    page.wait_for_function("map.dataset.environment==='night'")
    moon=page.locator('[data-f=moonDay]')
    def moon_pixel():
        return page.evaluate("""async()=>{
          const w=orientationQA.world, a=w.azimuth*Math.PI/180, e=w.elevation*Math.PI/180
          const at=[Math.sin(a)*Math.cos(e),40+Math.sin(e),Math.cos(a)*Math.cos(e)]
          orientationQA.view.setCam({pos:[0,40,0],at})
          const img=await createImageBitmap(await (await fetch(orientationQA.view.shot())).blob())
          const c=document.createElement('canvas');c.width=img.width;c.height=img.height
          const ctx=c.getContext('2d');ctx.drawImage(img,0,0);img.close()
          return Array.from(ctx.getImageData(c.width>>1,c.height>>1,1,1).data)
        }""")
    moon.fill('1')
    moon.dispatch_event('change')
    page.wait_for_function("orientationQA.world.moonDay===1")
    assert 'New moon' in page.locator('.moon-preview').inner_text()
    page.wait_for_timeout(550)
    new_moon=moon_pixel()
    moon.fill('16')
    moon.dispatch_event('change')
    page.wait_for_function("orientationQA.world.moonDay===16")
    assert 'Full moon' in page.locator('.moon-preview').inner_text()
    full_moon=moon_pixel()
    assert full_moon[0]>new_moon[0]+100,(new_moon,full_moon)
    page.locator('[data-a=day]').tap()
    page.evaluate("orientationQA.openSheet('settings')")
    for choice, kind in [('underground','underground'),('water','water'),('surface','day'),('auto','day')]:
        page.locator('[data-f=background]').select_option(choice)
        page.wait_for_function('(kind)=>map.dataset.environment===kind',arg=kind)
    page.locator('[data-f=creatureBearings]').select_option('all')
    page.evaluate("orientationQA.act('close')")
    # Keep a fixed eye while locking onto an underground floor or water.
    for x, target, expected in [(0,2,'day'),(0,-2,'day'),(2,0,'underground'),(-2,0,'water'),(0,2,'day')]:
        page.evaluate("""async ([x,target])=>{
            orientationQA.view.setCam({pos:[x,1,0],at:[target,1,0],mode:'pin'})
            await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
        }""",[x,target])
        assert page.evaluate("map.dataset.environment")==expected,(x,target,expected)
    page.evaluate("orientationQA.view.setCam({pos:[0,1,0],at:[0,1,-5]})")
    marker=page.locator('.map-bearing[data-target=hero-test]')
    marker.locator('b').wait_for()
    assert marker.evaluate("el=>getComputedStyle(el).pointerEvents")== 'none'
    page.evaluate("orientationQA.select('hero-test')")
    page.wait_for_function("document.querySelector('[data-target=hero-test]')?.dataset.styles.includes('selection')")
    page.evaluate("orientationQA.openSheet('roster')")
    page.locator('[data-a="watchCharacter:hero-test"]').click()
    assert page.evaluate("orientationQA.options.watchedCharacters[orientationQA.world.id].includes('hero-test')")
    page.evaluate("orientationQA.openSheet('settings')")
    page.locator('[data-f=creatureBearings]').select_option('off')
    page.evaluate("orientationQA.act('close')")
    page.evaluate("orientationQA.release()")
    page.set_viewport_size({'width':390,'height':844})
    page.wait_for_function("document.querySelector('[data-target=hero-test]')?.dataset.styles==='tracked'")
    assert not page.locator('[data-target=wolf-test]').count()
    assert marker.locator('b').is_visible()
    page.wait_for_function("document.querySelector('[data-target=hero-test] b').getBoundingClientRect().x < 380")
    bounds=marker.locator('b').bounding_box()
    assert 0 <= bounds['x'] < 380 and 0 <= bounds['y'] < 835, bounds
    print('Day and night presets, lunar controls, all backgrounds, roster switches and off-screen markers passed.')

    page.evaluate("""async()=>{
      const {environmentAt, makeHorizon}=await import('./horizon.js')
      const T=await import('./vendor/three.js')
      const {strata}=await import('./strata.js')
      const {bearingTargets}=await import('./bearings.js')
      const cells=[]
      for(let x=0;x<13;x++){
        cells.push({id:'lake'+x,x,z:0,base:-5,y:-4,liquid:'water',level:0})
        if(x) cells.push({id:'roof'+x,x,z:0,y:3,base:2})
      }
      const world={cells,items:[],skyTime:'day'}
      const g=strata(world)
      const env=(x,y,time='day')=>environmentAt({...world,skyTime:time},g,{x,y,z:0},{})
      const check=(v,t)=>{if(!v)throw Error(t)}
      check(env(2,1).kind==='underground','room stays underground')
      check(env(0,-1).kind==='water' && env(0,-1).glow>env(2,-1).glow && env(2,-1).glow>env(5,-1).glow,'connected cave light')
      check(env(12,-1).glow===0 && env(0,-1,'night').glow===0,'deep cave and night')
      const dryCamera={x:0,y:1,z:0}
      check(environmentAt(world,g,dryCamera,{waterView:'under'}).kind==='day','water tool must not move the camera')
      check(env(2,4).kind==='day' && env(2,-1).kind==='water','vertical camera travel')
      check(environmentAt(world,g,dryCamera,{background:'underground'}).kind==='underground','manual override')
      // Sample actual shader colours through a doorway and reverse mid-fade.
      const scene=new T.Scene(), horizon=makeHorizon(scene), light=new T.DirectionalLight()
      const gl=new T.WebGLRenderer()
      gl.setSize(5,5)
      const pixel=new Uint8Array(4), cam=new T.PerspectiveCamera(55,1,.1,100)
      const red=()=>{
        gl.render(scene,cam)
        const gpu=gl.getContext()
        gpu.readPixels(2,2,1,1,gpu.RGBA,gpu.UNSIGNED_BYTE,pixel)
        return pixel[0]
      }
      world.id='test'
      horizon.set(env(0,1),world,light)
      const bright=red()
      horizon.set(env(2,1),world,light)
      const now=performance.now()
      check(red()===bright,'no instant jump')
      horizon.advance(now+100,false)
      const middle=red()
      horizon.set(env(0,1),world,light)
      check(red()===middle,'no jump on reversal')
      horizon.advance(now+200,false)
      const returning=red()
      horizon.set(env(2,1),world,light)
      horizon.advance(now+3000,false)
      const dark=red()
      check(dark<middle && middle<returning && returning<bright && !horizon.advance(now+3100,false),'smooth fade and idle')
      gl.dispose()
      const hero={id:'hero',name:'Iris',role:'pc',x:0,y:0,z:2}
      const hidden={...hero,id:'hidden',role:'monster'}
      const options={actors:new Map([['hero',hero]]),selection:true,turn:true,current:'hidden',selected:'hidden',
        watched:['hidden','hero'],group:'off',order:['hidden','hero'],name:i=>i.name}
      const rows=bearingTargets({items:[hero,hidden],cells:[]},options)
      check(rows.length===1 && rows[0].key==='hero','remembered actor has no location')
      const stacked=bearingTargets({items:[hero],cells:[]},{...options,current:'hero',selected:'hero'})
      check(stacked.length===1 && stacked[0].styles.includes('turn') && stacked[0].styles.includes('selection'),'shared marker')
      const counted=bearingTargets({items:[hero],cells:[]},{...options,group:'encounter',watched:[],current:null,selected:null})
      check(counted.length===1 && counted[0].styles.includes('creature'),'encounter group')
    }""")
    page.evaluate("""async()=>{
      const {makeBearings}=await import('./bearings.js')
      const T=await import('./vendor/three.js')
      const {strata}=await import('./strata.js')
      const g=strata({cells:[{id:'ground',x:0,z:0,y:0,base:-1},{id:'cellar',x:0,z:0,y:-4,base:-5}]})
      const cam=new T.PerspectiveCamera(55,map.clientWidth/map.clientHeight,.1,100)
      cam.position.set(0,10,3)
      cam.lookAt(0,0,0)
      cam.updateMatrixWorld()
      const overlay=makeBearings(map,()=>{})
      const row={key:'floor-test',name:'Lower room',styles:['selection'],p:{x:0,y:-4,z:0}}
      overlay.draw([row],cam,g,{x:0,y:0,z:0},0,new Map(),new Map(),()=>null)
      const mark=document.querySelector('[data-target=floor-test]')
      if(mark?.querySelector('small').textContent!=='↓' || !mark.querySelector('i').hidden)
        throw Error('Expected projected floor-down mark')
      overlay.clear()
    }""")
    assert not errors, errors
    print('Connected water illumination, underground, concealed actors and encounter marker rules passed.')
    b.close()
