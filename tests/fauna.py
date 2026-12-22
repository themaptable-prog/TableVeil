"""Test the bestiary, posed meshes and editable fractional bases on a phone layout."""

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
    p.goto(base + "studio/?asset=cat", wait_until="domcontentloaded")
    p.wait_for_function("window.studioReady===true")
    print(
        p.evaluate("""async () => {
      const {catalogue,model,choices}=await import('../models.js')
      const {ages,motionPoses}=await import('../fauna.js')
      const {Registry,validateDefinition}=await import('../registry.js')
      const {Box3,Vector3}=await import('../vendor/three.js')
      const {footprint}=await import('../footprints.js')
      const get=id=>byId.get(id)
      const byId=new Map(catalogue.map(d=>[d.id,d]))
      const check=(v,name)=>{if(!v)throw Error(name)}
      const animals=catalogue.filter(d=>d.kind==='monster'&&d.modelSpan)
      const dragons=animals.filter(d=>d.strain)
      const strains=new Set(dragons.map(d=>d.strain))
      check(strains.size===13&&ages.length===7,'Expected all dragon strains and ages')
      for(const d of animals) validateDefinition(d)
      const sizeOf=(d,pose='stand')=>{
        const group=model(d,{pose},get,'low')
        const box=new Box3().setFromObject(group)
        const dims=box.getSize(new Vector3())
        check(dims.toArray().every(v=>Number.isFinite(v)&&v>0),d.id+' has empty '+pose)
        if(motionPoses.includes(pose)) check(Math.abs(box.min.y)<.0001,d.id+' '+pose+' anchor')
        group.traverse(o=>{o.geometry?.dispose(); o.material?.dispose()})
        return dims
      }
      for(const strain of strains){
        const growth=[]
        for(let n=0;n<ages.length;n++){
          const d=dragons.find(d=>d.strain===strain&&d.age===ages[n])
          const span=[.5,1,2,3,4,6,8][n]
          const b=footprint({asset:d.id},get)
          check(b.width===span&&b.depth===span,d.id+' footprint')
          const dims=sizeOf(d)
          growth.push((dims.y/span).toFixed(4))
        }
        check(new Set(growth).size>2,strain+' proportions')
      }
      check(sizeOf(get('reef-dragon-ancient'),'fly').x>sizeOf(get('reef-dragon-ancient'),'swim').x*1.5,'Wings do not fold')
      check(motionPoses.every(p=>choices.pose.includes(p)),'Missing Studio poses')
      const actors=catalogue.filter(d=>d.kind==='hero'||d.kind==='monster')
      for(const d of actors){
        const sizes=['swim','dive','swim-up'].map(pose=>sizeOf(d,pose).toArray().join(','))
        check(new Set(sizes).size===3,d.id+' swimming directions')
      }
      for(const id of ['cat','dog','mouse','knight','trout','reef-dragon-ancient'])for(const pose of motionPoses)sizeOf(get(id),pose)
      const reg=new Registry(catalogue)
      await reg.ready
      const copy=await reg.save({...get('cat'),baseWidth:.125,baseDepth:.375,pose:'swim-up',fixedBase:true},{fork:true})
      const report=await reg.inspect(await reg.export([copy.id]))
      check(!report.errors.length&&report.rows[0].status==='unchanged','Archive failure')
      const saved=report.rows[0].def
      check(saved.fixedBase&&saved.pose==='swim-up'&&saved.baseWidth===.125&&saved.baseDepth===.375,'Base or pose lost')
      return {animals:animals.length,ages:ages.length,strains:strains.size,swimmers:actors.length}
    }""")
    )
    readout = p.locator("#baseReadout")
    assert "0.5 × 0.5" in readout.inner_text()
    for field, value in [("baseWidth", "0.125"), ("baseDepth", "0.375")]:
        control = p.locator(f'[data-field="{field}"]')
        control.fill(value)
        control.blur()
        assert control.input_value() == value
    assert "0.125 × 0.375" in readout.inner_text()
    p.locator('[data-field="fixedBase"]').check()
    pose = p.locator('[data-field="pose"]')
    pose.select_option("swim-up")
    assert pose.input_value() == "swim-up"
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    print("PASS bestiary, swim poses, growth stages and fractional Studio bases")
    browser.close()
