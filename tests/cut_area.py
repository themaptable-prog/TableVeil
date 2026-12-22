"""Measure the camera opening and exercise slider-sized changes without reloading a scene."""

from testbase import base, launch, route, sync_playwright


def serve(request):
    if request.request.url == base:
        request.fulfill(
            content_type="text/html",
            body="""<!doctype html><title>Camera aperture</title>
                <link rel="stylesheet" href="./style.css">
                <div id="app"><canvas id="map"></canvas><div id="labels"></div></div>""",
        )
    else:
        route(request)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=0.6,
        has_touch=True,
        service_workers="block",
    )
    context.route("**/*", serve)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(error.stack))
    page.goto(base)
    report = page.evaluate("""async()=>{
        const {buildTerrain}=await import('./terrain.js')
        const {createView}=await import('./view.js')
        const {catalogue}=await import('./models.js')
        const {createWorld}=await import('./world.js')
        const {cutRadius}=await import('./cutaway.js')
        function check(ok,text){if(!ok)throw Error(text)}
        const defs=new Map(catalogue.map(i=>[i.id,i])), get=id=>defs.get(id)
        const w=createWorld(1,27), floors=w.cells.slice()
        const origin=floors.find(c=>c.x===0&&c.z===0)
        const pin={...origin,cellId:origin.id,face:'top'}
        const lids=floors.map(c=>({...c,id:'lid-'+c.id,base:2,y:2.5,mat:'granite'}))
        w.cells.push(...lids)
        const untouched=JSON.stringify(w)
        const group=buildTerrain(w,get,{quality:'low'})
        const hidden=group.children.find(m=>m.userData.terrain).userData.occluded
        const reveal=(area,height=30)=>{
            group.userData.setFocus(pin,cutRadius(area),{x:0,y:height,z:0})
            check(!floors.some(c=>hidden.has(c)),'The active level must stay intact')
            return hidden.size
        }
        const original=reveal(1), enlarged=reveal(), widest=reveal(16)
        check(original===21,'The 1× setting restores the previous opening')
        check(enlarged>=original*4&&widest>enlarged,'Larger default and maximum')
        check(reveal(4)===enlarged&&reveal(0)===original&&reveal(40)===widest,'Clamp area to the slider limits')
        check(reveal(16,1.8)===0,'Keep slabs above a low camera')
        let count=0
        for(let area=1;area<=16;area++){
            const n=reveal(area)
            check(n>=count,'An increasing setting must never narrow the opening')
            count=n
        }
        for(const y of [3,4,6,8,12,18,32,64,110]){
            const legacy=reveal(1,y)
            check(reveal(4,y)>=legacy*4,'Default ceiling opening at elevation '+y)
        }
        group.userData.setFocus(null)
        check(!hidden.size&&JSON.stringify(w)===untouched,'Restore the view and preserve authored state')

        const wall={...origin,id:'front',x:1,z:1,base:-1,y:2.5}
        const rear={...wall,id:'rear',z:-1}, step={...wall,id:'step',x:-1,y:.25}
        const house={...wall,id:'house',building:'house',z:-1,base:2.75,y:3}
        const angled=buildTerrain({...w,cells:[origin,wall,rear,step,house]},get,{quality:'low'})
        const missing=angled.children.find(m=>m.userData.terrain).userData.occluded
        const lean=(area,sign=1)=>angled.userData.setFocus(pin,cutRadius(area),{x:0,y:10,z:10*sign})
        lean(1)
        check(!missing.size,'Narrow view keeps flanking walls')
        lean(4)
        check(missing.size===1&&missing.has(wall),'Open the foreground, keep the rear wall, house and step')
        lean(4,-1)
        check(!missing.has(wall)&&missing.has(rear),'Opening follows a rotating camera')

        const view=createView(document.getElementById('map'),()=>{},()=>{})
        const options={grid:.2,quality:'low',cut:true,cells:[],markers:[],activePick:pin,reducedMotion:true}
        const camera={pos:[0,70,.12],at:[0,0,0]}
        const hit=(x,y=0,z=0)=>{
            const p=view.project({x,y,z})
            check(p.x>0&&p.x<390&&p.y>0&&p.y<844,'Test point inside the viewport')
            return view.hit(p.x,p.y)
        }
        view.show(w,get,{...options})
        view.setCam(camera)
        check(hit(4)?.cell?.y===0,'Open a wider area on first load')
        view.cutArea(1)
        check(hit(4)?.cell?.y===2.5,'Narrow area restores overhead hits')
        view.cutArea(4)
        check(hit(4)?.cell?.y===0&&hit(7)?.cell?.y===2.5,'Nearby and distant ceiling picks')
        view.cutArea(16)
        check(hit(7)?.cell?.y===0,'Widest setting takes effect on the next hit')
        const saved=lids.find(c=>c.x===4&&c.z===0)
        view.mark({shownCovers:[saved.id]})
        check(hit(4)?.cell?.id===saved.id&&hit(3)?.cell?.y===0,'Explicitly shown cover wins')
        view.mark({shownCovers:[],cut:false})
        check(hit(4)?.cell?.y===2.5,'Cutaway off restores drawing and picking')
        for(const many of [false,true]){
            const item={id:'high',asset:'crate',x:3,z:0,y:2,rot:0,role:'object',scale:1}
            const items=[item,{...item,id:'low',x:-2,y:0},{...item,id:'hero',asset:'knight',role:'pc',x:-3},
                {...item,id:'monster',asset:'wolf',role:'monster',x:-4}]
            if(many)for(let n=0;n<325;n++)items.push({...item,id:'distant-'+n,x:80+n})
            view.show({...w,cells:floors,items},get,{...options})
            const ids=()=>hit(3,2.4)?.item?.id
            check(!ids(),'Raised scenery fades for '+(many?'batched':'individual')+' models')
            check(hit(-2,.4)?.item?.id==='low','A low prop is still tappable')
            check(hit(-3,2.5)?.item?.id==='hero','PCs are never cut')
            check(hit(-4,2.3)?.item?.id==='monster','An actor next to the selected point remains tappable')
            view.cutArea(1)
            check(ids()==='high','Original scenery area')
            view.cutArea(4)
            check(!ids(),'Reapply enlargement to scenery')
            view.mark({selected:'high'})
            check(ids()==='high','Active model wins')
            view.mark({selected:null,ordered:['high']})
            check(ids()==='high','Ordered selection wins')
            view.mark({ordered:[],shownCovers:['high']})
            check(ids()==='high','Shown scenery wins')
            view.mark({shownCovers:[],cut:false})
            check(ids()==='high','Restore solid scenery')
            const facade={...item,id:'facade',asset:'wall',x:1,z:1,y:0,building:'house'}
            view.show({...w,cells:floors,items:[facade,...items.slice(4)]},get,{...options})
            view.setCam({pos:[0,14,14],at:[0,0,0]})
            const wallPick=()=>hit(1,.45,1)?.item?.id
            check(!wallPick(),'Wider area clears a wall beside the centre ray')
            view.mark({activePick:null})
            check(wallPick()==='facade','Keep building entrances tappable while panning')
            view.mark({activePick:pin})
            view.cutArea(1)
            check(wallPick()==='facade','Narrowing restores wall picks')
            view.cutArea(4)
            view.setCam({pos:[0,14,-14],at:[0,0,0]})
            check(wallPick()==='facade','Wall picks return on the far side of the point')
            view.setCam(camera)
        }
        view.clear()
        return {original,enlarged,widest}
    }""")
    assert not errors, errors
    print("PASS · Camera aperture, foreground and roof picks, selected pieces and restoration", report)
    browser.close()
