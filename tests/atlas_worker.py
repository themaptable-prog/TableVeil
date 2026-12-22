"""Exercise long paths, profiles and preview bounds through a real module worker."""

from testbase import base, launch, route, sync_playwright


def serve(request):
    if request.request.url == base:
        request.fulfill(
            content_type="text/html", body="<!doctype html><title>World worker</title>"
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
            page.evaluate("""async()=>{
          const {createAtlas,atlasPatch,packAtlas,atlasEditCopy,atlasRect,sampleAtlas,verifyAtlas}=await import('./atlas.js')
          const {catalogue}=await import('./models.js')
          const {landscapeBounds,applyLandscape}=await import('./landscape.js')
          const {difference,inverse,same}=await import('./world.js')
          const defs=Object.fromEntries(catalogue.map(d=>[d.id,d]))
          const worker=new Worker('./world-worker.js',{type:'module'})
          let id=0
          function query(w,p,fail=false){
            return new Promise((resolve,reject)=>{
              const timer=setTimeout(()=>reject(Error('Preview timed out for '+p.tool)),30000)
              worker.onerror=e=>reject(Error(e.message))
              worker.onmessage=({data})=>{
                clearTimeout(timer)
                if(data.id!==id||!!data.error!==fail)reject(Error(p.tool+' unexpected response '+data.error))
                else resolve(data)
              }
              worker.postMessage({kind:'preview',id:++id,w:packAtlas(w),p,defs,b:landscapeBounds(p)})
            })
          }
          const check=(ok,msg)=>{if(!ok)throw Error(msg)}
          const full=createAtlas(1000)
          const p={shape:'path',width:3,points:[{x:-500,z:-500},{x:499,z:499}],seed:823,feature:'cross'}
          const section=await query(full,{...p,tool:'section'})
          check(!section.ops.length&&section.profile.length>1400,'Cross-section should be read-only')
          for(const s of section.profile){
            const c=sampleAtlas(full,s.x,s.z)
            check(s.y===(c.level??c.y),'Incorrect profile sample')
          }
          const counts={}
          for(const tool of ['road','river']){
            const {ops,profile}=await query(full,{...p,tool,width:tool==='river'?8:3,grade:true,bridge:true,lights:true})
            check(ops.length>3000&&profile.length===section.profile.length,'Long path missing')
            const edited=atlasPatch(full,ops)
            check(edited&&verifyAtlas(edited.atlas),'Invalid atlas delta')
            for(const x of [-499,-255,-33,97,323,498]){
              const c=sampleAtlas(edited,x,x)
              check(c.feature==='cross'||c.liquid,'Missing '+tool+' at '+x)
            }
            const restored=atlasPatch(edited,inverse(ops))
            check(restored&&Object.keys(restored.atlas.regions).length===0,'Undo left sparse records')
            counts[tool]=ops.length
          }
          const huge={...p,shape:'area',width:8}
          const district=await query(full,{...huge,tool:'town'},true)
          const saturated=await query(full,{...huge,tool:'raise'},true)
          check(/10,000/.test(district.error)&&/48,000/.test(saturated.error),'Oversize preflight')
          const nearby={...p,tool:'tunnel',points:[{x:207,z:312},{x:231,z:344},{x:264,z:338}],roughness:.27,lights:true}
          const bounds=landscapeBounds(nearby)
          const src=atlasRect(full,bounds.x0,bounds.z0,bounds.x1,bounds.z1)
          const draft=atlasEditCopy(src)
          applyLandscape(draft,nearby,id=>defs[id])
          const sparse=await query(full,nearby)
          check(same(difference(src,draft),sparse.ops),'Sparse stroke differs from rectangular reference')
          const town=await query(full,{...p,points:[{x:87,z:123},{x:186,z:222}],shape:'area',tool:'town',finish:'furnished',district:'city'})
          check(town.ops.length>10000&&town.ops.some(o=>o.next?.building),'Furnished city preview')
          counts.district=town.ops.length
          const item={id:'floating',x:0,z:0,y:5,asset:'crate',role:'object',anchorMode:'clearance',offsetY:5,rot:0,scale:1}
          const child={...item,id:'equipment',x:5,y:6,parent:'floating'}
          const change=i=>({bucket:'items',id:i.id,old:null,next:i})
          const blank=createAtlas(1000,true)
          const anchor=atlasPatch(blank,[change(item),change(child)])
          const lift={...p,tool:'raise',width:1,strength:2,points:[{x:0,z:0}]}
          const moved=await query(anchor,lift)
          check(moved.ops.find(o=>o.id==='floating')?.next.y===7&&moved.ops.find(o=>o.id==='equipment')?.next.y===8,'Anchors or attached child did not follow terrain')
          const blocker={...item,id:'wide',x:-4,y:0,baseWidth:8,baseDepth:8,protected:true}
          const protectedArea=await query(atlasPatch(blank,[change(blocker)]),lift)
          check(protectedArea.ops.length===0,'Large occupied base ignored outside brush')
          worker.terminate()
          return {...counts,profileSamples:section.profile.length,tunnel:sparse.ops.length}
        }""")
        )
        print(
            "PASS · Long atlas strokes, profiles, sparse selection, preview limits and anchors"
        )
    finally:
        browser.close()
