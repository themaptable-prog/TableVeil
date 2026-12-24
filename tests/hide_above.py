"""Layers on a phone, including a private room, real pointer drags and View As."""
from testbase import base, root, route, launch, sync_playwright, load

def serve(r):
    if r.request.url != base+'app.js':
        return route(r)
    r.fulfill(content_type='text/javascript',body=(root/'app.js').read_text()+"""
    window.layersTest={get w(){return shown},get shown(){return depthMap(coverMap(shown))},
     get height(){return viewFloor},get all(){return allAbove},get locked(){return !!cutLock},
     view, act, lookAtPiece, cutSteps,opts, get, refresh, setWorld}
    """)

with sync_playwright() as pw:
    b=launch(pw)
    c=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,
        device_scale_factor=.65,service_workers='block')
    c.route('**/*',serve)
    p=load(c)
    p.set_default_timeout(40000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(e.stack))
    js=p.evaluate
    p.select_option('.home-detail select','ultra')
    p.tap('.deep-demo')
    p.wait_for_selector('#hud .layer-key')
    js("""async()=>{
     const {floorsFor,roomHeight,hideAbove}=await import('./floors.js')
     const w=layersTest.w, data=JSON.stringify(w)
     const stop=floorsFor(w).map(f=>f.y)
     const expect=(v,t)=>{if(!v)throw new Error(t)}
     expect(stop.includes(0)&&stop.includes(-4)&&stop.includes(-6)&&stop.includes(4)&&stop.length<=6,'stair grouping')
     const dragon=w.items.find(i=>i.id==='dm-dragon')
     expect(roomHeight(w,dragon)===4,'floating dragon')
     const upper=hideAbove(w,4), lower=hideAbove(w,-4)
     expect(upper.items.includes(dragon)&&!lower.items.includes(dragon),'airspace')
     expect(upper.cells.some(c=>c.cutCap&&c.y>4&&c.cutFloor===4),'preserve walls')
     expect(lower.cells.some(c=>c.level===-4&&!c.hideWater),'wet')
     expect(hideAbove(w,-6).cells.filter(c=>c.liquid).every(c=>c.hideWater),'expose bed')
     expect(lower.cells===hideAbove(w,-4).cells,'cache')
     expect(JSON.stringify(w)===data,'map mutated')
     layersTest.lookAtPiece(dragon)
    }""")
    key=p.locator('#hud .layer-key')
    rail=p.locator('.cut-depth')
    def tap(code):
        p.locator(f'[data-a="{code}"]:visible').first.tap()
    key.tap()
    assert js('layersTest.height===4')
    assert rail.is_visible() and p.locator('#hud [data-a=cutSettings]').count()==0
    tap('lowerfloor')
    assert js('layersTest.height===0')
    tap('lowerfloor')
    assert js('layersTest.height===-4')
    tap('depth:find')
    assert js('Math.abs(layersTest.view.snap().at[1]+4)<.5')
    tap('depth:lock')
    js('layersTest.lookAtPiece(layersTest.w.items.find(i=>i.id==="dm-dragon"))')
    assert js('layersTest.height===-4 && layersTest.locked')
    tap('depth:lock')
    tap('depth:fold')
    assert rail.locator('input').count()==0 and js('layersTest.height===-4')
    tap('depth:fold')
    r=rail.locator('input')
    box=r.bounding_box()
    x=box['x']+box['width']/2
    p.touchscreen.tap(x,box['y']+2)
    assert js('layersTest.height===0 && !layersTest.all')
    touch=c.new_cdp_session(p)
    for event, rate in [('touchStart',.6),('touchMove',.76),('touchMove',.97),('touchEnd',None)]:
        touch.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=(
            [dict(id=1,x=x,y=box['y']+box['height']*rate)] if rate is not None else [])))
    p.wait_for_function('layersTest.height===-6 && !layersTest.all')
    assert not p.locator('.floor-peek').is_visible()
    p.mouse.move(x,box['y']+box['height']*.7)
    p.mouse.down()
    p.mouse.move(x,box['y']+1,steps=5)
    p.mouse.up()
    p.wait_for_function('layersTest.all')
    assert js('layersTest.shown.cells.length===layersTest.w.cells.length')
    tap('lowerfloor')
    assert not js('layersTest.all')
    tap('depth:value')
    p.fill('#depth-number','1.5')
    p.press('#depth-number','Enter')
    assert js('layersTest.height===1.5')
    rail.locator('.depth-label').dblclick(delay=60)
    assert not rail.is_visible() and js('layersTest.height===null && layersTest.opts.cut')
    k=key.bounding_box()
    cdp=c.new_cdp_session(p)
    cdp.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[dict(id=1,x=k['x']+12,y=k['y']+12)]))
    p.wait_for_selector('.layer-quick')
    cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    assert js('layersTest.height===null')
    p.select_option('[data-f=wallHeight]','foundation')
    tap('depth:advanced')
    p.select_option('[data-f=section]','full')
    assert js("layersTest.opts.wallHeight==='foundation'&&layersTest.opts.section==='full'")
    tap('close')
    key.tap()
    for width,height in [(320,568),(568,320),(844,390),(768,1024),(1180,820),(390,844)]:
        p.set_viewport_size(dict(width=width,height=height))
        p.wait_for_timeout(80)
        assert rail.evaluate("""e=>[...e.querySelectorAll('input,button')].every(b=>{
          const r=b.getBoundingClientRect()
          return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)) && r.top>=0 && r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight && r.width>0
        })"""),(width,height)
    key.tap()
    assert js('!layersTest.opts.cut && layersTest.height===null')
    key.tap()
    assert js('layersTest.opts.cut && layersTest.height===null')
    tap('mode:Play')
    key.tap()
    assert js('layersTest.cutSteps().every(s=>s.y!==4 && s.y!==-4 && s.y!==-6)')
    assert not js('layersTest.shown.items.some(i=>i.id==="dm-dragon")')
    key.click(button='right')
    tap('depth:advanced')
    assert not p.locator('[data-a="depth:slice"]').count()
    assert not errors,errors
    print('PASS · Hide above, stops, ceiling clearance, find, lock, collapse, drag, custom height, hold, six viewports, View As.')
    b.close()
