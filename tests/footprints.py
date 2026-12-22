"""Grid-base rules across model designs, world layers, and phone Studio controls."""

from testbase import base, launch, route, sync_playwright

with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        service_workers="block", viewport={"width": 375, "height": 812}, has_touch=True
    )
    context.route("**/*", route)
    p = context.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(base + "studio/?asset=ember-dragon", wait_until="domcontentloaded")
    p.wait_for_function("window.studioReady===true")
    print(
        p.evaluate("""async () => {
      const {catalogue}=await import('../models.js')
      const {Registry,validateDefinition}=await import('../registry.js')
      const {baseSize,footprint,fitFootprint,footprintIndex,snapBase}=await import('../footprints.js')
      const reg=new Registry(catalogue)
      await reg.ready
      const get=(id,pin)=>reg.get(id,pin)
      const check=(v,name)=>{if(!v)throw Error(name)}
      const at=(asset,x=0,z=0,y=0,more={})=>({asset,x,y,z,...more})
      const dims=(item)=>{const b=footprint(item,get);return b.width+'×'+b.depth}
      for(const d of catalogue) {
        const b=footprint(at(d.id),get)
        check(Number.isInteger(b.width*8)&&Number.isInteger(b.depth*8)&&b.tiles.length&&b.width*b.depth===b.tiles.reduce((n,t)=>n+t.width*t.depth,0),d.id)
      }
      const tiny={cells:[{x:0,z:0,y:0,base:-1}],items:[]},tinyIndex=footprintIndex(tiny,get)
      for(let x=0;x<8;x++)for(let z=0;z<8;z++){
        const mouse=at('mouse',0,0,0,{id:'mouse'+x+z})
        Object.assign(mouse,snapBase(mouse,get,{x:x/8-.44,z:z/8-.44}))
        check(fitFootprint(tiny,mouse,get,tinyIndex).ok,'Tiny actor overlapped a neighbour')
        tinyIndex.reserve(mouse)
        check(!fitFootprint(tiny,{...mouse,id:'rival'},get,tinyIndex).ok,'Coincident mouse')
      }
      check(dims(at('kitten'))==='0.25×0.25'&&dims(at('mouse'))==='0.125×0.125','Natural bases')
      check(dims(at('cat',0,0,0,{scale:4,fixedBase:true}))==='0.5×0.5','Uncoupled model and footprint')
      check(fitFootprint(tiny,at('cat',0,0,1,{anchorMode:'fixed'}),get,tinyIndex).ok,'Hover over occupied ground')
      const dragon=at('ember-dragon')
      check(dims(dragon)==='2×2' && dims({...dragon,scale:2})==='4×4','Growing dragon')
      check(dims({...dragon,scale:.46})==='1×1' && dims({...dragon,widthScale:1.55})==='3×2','Creature proportions')
      const bridge=at('bridge')
      check(dims(bridge)==='3×1'&&dims({...bridge,rot:-90})==='1×3','Turning a bridge')
      check(dims({...dragon,baseWidth:4,baseDepth:1,rot:90})==='1×4','Instance override')
      const custom={kind:'prop',shape:'custom',parts:[
          {id:'foot',w:2,h:.4,d:.5,y:.2},
          {id:'sunshade',w:6,h:.5,d:5,y:1.75}
      ]}
      check(dims(custom)==='2×1','Foliage or overhang should not reserve space')
      custom.parts[0].ry=90
      check(dims(custom)==='1×2','Rotated part')
      custom.parts=[{id:'foot',x:-1,y:0,w:.4,h:.3,d:.4}]
      check(footprint(custom,get).left===-1,'West support')
      check(footprint({...custom,rot:90},get).tiles[1].z===1,'West support facing south')
      custom.parts=[{id:'link',asset:'bridge',socket:'slot'}]
      custom.sockets=[{id:'slot',ry:90}]
      check(dims(custom)==='1×3','Nested linked support')
      const w={cells:[],items:[]}
      for(let x=0;x<2;x++)for(let z=0;z<2;z++){
        w.cells.push({x,z,y:0,base:-.5,openBottom:true})
        w.cells.push({x,z,y:3,base:2.4})
      }
      const fit=(i,index)=>fitFootprint(w,i,get,index)
      check(fit(dragon).ok,'Supported at lower level')
      check(fit({...dragon,y:3}).ok,'Supported at upper level')
      check(fit({...dragon,z:-1}).conflicts===2,'Two missing squares at map edge')
      w.cells[0].y=-.5
      check(fit(dragon).conflicts===1,'Uneven floor')
      w.cells[0].y=0
      const knight=at('knight',1,1,0,{id:'hero'})
      w.items.push(knight)
      check(fit(dragon).conflicts===1,'Crossing occupied tile')
      check(fit({...knight}).ok,'Moving self')
      check(fit({...dragon,y:3}).ok,'Overpass clear')
      check(fit({...dragon,scale:2}).tiles[5].reason==='Blocked by terrain','Low overhead')
      check(fit(bridge).ok&&!fit(bridge).solid,'Shareable base')
      w.items=[]
      w.cells[1].openTop=true
      check(fit({...dragon,y:3}).conflicts===1,'Open top')
      w.cells[1].openTop=false
      check(fit({...dragon,y:-9}).tiles.every(t=>t.reason==='Blocked by terrain'),'Open bottom')
      const index=footprintIndex(w,get)
      index.reserve(knight)
      check(fit(dragon,index).conflicts===1,'Sequential painting')
      index.reserve({...knight,y:3})
      check(fit(dragon,index).ok&&!fit({...dragon,y:3},index).ok,'Queued moves vacate old squares')
      index.release(knight.id)
      check(fit({...dragon,y:3},index).ok,'Freed square')
      const design={...get('house'),baseWidth:3,baseDepth:4,baseSolid:false}
      for(const invalid of [{baseWidth:2.51},{baseDepth:.0625},{baseDepth:0},{baseWidth:33},{baseSolid:'yes'}]){
        let rejected=false
        try{validateDefinition({...design,...invalid})}catch(e){rejected=true}
        check(rejected,'Invalid dimensions were accepted')
      }
      const copy=await reg.save(design,{fork:true})
      const pack=await reg.export([copy.id])
      const plan=await reg.inspect(pack)
      check(!plan.errors.length&&plan.rows[0].status==='unchanged','Asset archive round trip')
      const restored=baseSize(plan.rows[0].def,get)
      check(restored.width===3&&restored.depth===4&&!restored.solid,'Restored base')
      await reg.save({...copy,baseWidth:5})
      check(dims(at(copy.id))==='5×4'&&dims({...at(copy.id),pin:copy.rev})==='3×4','Revision pin')
      const big={cells:[],items:[]}
      for(let x=0;x<100;x++) for(let z=0;z<100;z++) {
         big.cells.push({x,z,y:0})
         if(z%2===0) big.items.push(at('tree',x,z))
      }
      const t=performance.now()
      const idx=footprintIndex(big,get)
      for(let z=0;z<100;z++)check(fitFootprint(big,at('knight',30,z),get,idx).ok===!!(z%2),'Index')
      return {designs:catalogue.length,largeSceneMs:Math.round(performance.now()-t)}
    }""")
    )
    readout = p.locator("#baseReadout")
    assert "2 × 2" in readout.inner_text()
    width = p.locator('[data-field="baseWidth"]')
    width.fill("3")
    width.blur()
    assert "3 × 2" in readout.inner_text()
    p.locator('[data-field="baseSolid"]').uncheck()
    p.locator('[data-action="autoBase"]').click()
    assert "Auto" in readout.inner_text() and width.input_value() == "2"
    p.locator("#undo").click()
    assert width.input_value() == "3"
    p.locator("#redo").click()
    assert width.input_value() == "2"
    assert not p.locator('[data-field="baseSolid"]').is_checked()
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    print(
        "PASS Studio grid bases, revisions, scaled/rotated footprints and multi-level reservations"
    )
    browser.close()
