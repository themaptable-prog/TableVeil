"""Exercise the production state transport with several independent browser tabs.
CHROMIUM=/path/to/chrome python3 tests/status.py
"""

from testbase import base, launch, route, sync_playwright

scene = """<!doctype html><title>TableVeil state checks</title>
<body><script type="module">
import {Session,visiblePoint} from './sync.js'
import {Registry} from './registry.js'
import {catalogue} from './models.js'
import {createWorld,patch,largeWorldIndex} from './world.js'
const reg=new Registry(catalogue)
await reg.ready
window.world=createWorld(1,9)
world.items.push(
 {id:'hero',asset:'knight',role:'pc',x:0,y:0,z:0,rot:0,scale:1,note:'Host only'},
 {id:'chest',asset:'chest',role:'object',x:1,y:0,z:1,rot:0,scale:1,note:'Host only'},
 {id:'trap',asset:'trap',role:'trap',private:true,x:2,y:0,z:1,rot:0,scale:1}
)
window.valley=()=>{window.world=createWorld(largeWorldIndex); session.reset()}
window.visiblePoint=visiblePoint
window.notes=[]
window.log=[]
window.session=new Session(reg,{
 world:()=>world,
 commit:(ops,label,author,record=true)=>{
   const next=patch(world,ops)
   if(!next)return false
   next.rev++
   world=next
   log.push({label,author,record})
   session.publish()
   return true
 },
 camera:cam=>{window.screenCamera=cam},
 closed:result=>{window.closedView=result},
 note:s=>notes.push(s)
})
window.link=session.link
window.hero=()=>world.items.find(i=>i.id==='hero')
window.changeHero=(x)=>{const old=hero();return session.edit([{bucket:'items',id:old.id,old,next:{...old,x}}])}
window.seat=role=>[...session.members.values()].find(m=>m.role===role)
window.alter=(bucket,id,changes)=>{
 const old=session.remote[bucket].find(i=>i.id===id)
 return session.edit([{bucket,id,old,next:changes?{...old,...changes}:null}],'Shared test edit')
}
window.mark=()=>session.mark({pc:'hero',target:{x:0,z:1,y:0},type:'Attention'})
link.open('auto')
</script></body>"""


def serve(r):
    if r.request.url == base:
        r.fulfill(content_type="text/html", body=scene)
    else:
        route(r)


with sync_playwright() as pw:
    browser = launch(pw)
    c = browser.new_context(
        viewport={"width": 390, "height": 820}, has_touch=True, is_mobile=True
    )
    c.set_default_timeout(20000)
    c.route("**/*", serve)
    errors = []

    def page(fragment=""):
        p = c.new_page()
        p.on("pageerror", lambda e: errors.append(e.stack))
        p.goto(base + fragment)
        p.wait_for_function("!!window.session")
        return p

    host = page()
    host.evaluate("link.open('host')")
    host.select_option("#tv-link-method", "browser")
    host.click("#tv-link-start")
    code = host.evaluate("link.code")

    def join(role):
        p = page("#join=" + code)
        p.fill("#tv-link-name", role + " guest")
        p.select_option("#tv-link-role", role)
        p.click("#tv-link-connect")
        host.click(".tv-link-approve")
        p.wait_for_function("link.connected && session.sequence>=1")
        return p

    try:
        assert host.evaluate("""()=>{
    const c={x:4,z:-1,y:5,base:1}, scene={cells:[c],items:[]}
    const check=y=>visiblePoint(scene,{x:4,z:-1,y})
    if(!check(1)||!check(3)||check(0)||check(6))return false
    c.openTop=true
    if(!check(27)||check(0))return false
    c.openTop=false
    c.openBottom=true
    if(!check(-12)||check(6))return false
    c.hidden=true
    return !check(2)
  }""")
        dm = join("dm")
        player = join("player")
        table = join("table")
        assert host.evaluate("session.assign(seat('player').id,'hero')")
        assert host.evaluate(
            "session.grant(seat('dm').id,{build:true,move:true,publish:true,tv:true})"
        )
        player.wait_for_function("session.assigned==='hero'")
        table.wait_for_function("session.remote?.items.some(i=>i.id==='hero')")
        dm.wait_for_function("session.me.caps.publish")
        # A co-DM's roll and optical zoom must reach the public table intact.
        view = dict(pos=[4, 6, 5], at=[2, 0, 3], mode="pin", lens=20, roll=-0.32)
        assert dm.evaluate("v=>session.camera(v)", view)
        table.wait_for_function("window.screenCamera?.mode==='pin'")
        assert table.evaluate("screenCamera") == view
        assert not player.evaluate("v=>session.camera(v)", view)
        assert not player.evaluate("!!window.screenCamera")
        for invalid in [dict(lens=0), dict(roll="NaN"), dict(mode="debug")]:
            assert not host.evaluate("v=>session.camera(v)", {**view, **invalid})
        legacy = dict(pos=[1, 2, 3], at=[0, 0, 0])
        assert host.evaluate("v=>session.camera(v)", legacy)
        table.wait_for_function("window.screenCamera?.pos[0]===1")
        assert table.evaluate("screenCamera") == legacy
        print("Shared camera permissions, lens, roll and legacy views passed")
        assert player.evaluate("mark()")
        dm.wait_for_function("session.markers.length===1")
        assert not table.evaluate("session.setPaused(true)||session.requestPause()")
        assert not player.evaluate("session.setPaused(true)||session.liveUndo()")
        assert player.evaluate("session.requestPause()")
        for guest in [host, player, dm]:
            guest.wait_for_function("session.pauseRequests.length===1")
        assert not table.evaluate("session.pauseRequests.length")
        assert not player.evaluate("session.requestPause()")
        assert dm.evaluate("session.dismissPause(session.pauseRequests[0].id)")
        player.wait_for_function("!session.pauseRequests.length")
        assert player.evaluate("session.requestPause()")
        host.wait_for_function("session.pauseRequests.length")
        host.evaluate("""()=>{
    const m=seat('player')
    session.command(m,{t:'turn',pc:'hero',wid:world.id,rot:22})
    session.command(m,{t:'turn',pc:'hero',wid:world.id,rot:73})
    session.setPaused(true)
    window.still=JSON.stringify(world)
  }""")
        for guest in [host, player, dm, table]:
            guest.wait_for_function(
                "session.status==='paused'&&session.pausedBy==='Host'&&!session.pauseRequests.length"
            )
            assert not guest.evaluate(
                "session.clearMarkers()||session.dismiss(session.markers[0]?.id)||session.table('party',true)||session.preview({x:1,y:0,z:0})"
            )
        late = join("dm")
        assert late.evaluate("session.paused")
        assert not host.evaluate(
            "session.reset()||changeHero(2)||session.assign(seat('player').id,null)"
        )
        assert not dm.evaluate(
            "session.edit([{bucket:'settings',id:'sun',old:1,next:0}])||session.liveUndo()"
        )
        assert not player.evaluate(
            "mark()||session.turn('hero',133)||session.setPaused(false)"
        )
        host.evaluate("""()=>{
   const old={...hero()};delete old.note
   session.command(seat('dm'),{t:'edit',action:'unsafe',epoch:session.statusEpoch,wid:world.id,ops:[{bucket:'items',id:'hero',old,next:{...old,x:4}}]})
   session.command(seat('player'),{t:'pause',value:false,epoch:session.statusEpoch})
   session.command(seat('player'),{t:'clearMarkers',wid:world.id,epoch:session.statusEpoch})
  }""")
        host.wait_for_timeout(170)
        assert host.evaluate(
            "session.paused&&still===JSON.stringify(world)&&session.markers.length===1"
        )
        assert late.evaluate("session.setPaused(false)")
        for guest in [host, player, dm, table, late]:
            guest.wait_for_function("session.active")
        host.evaluate("""()=>{
   session.command(seat('player'),{t:'clearMarkers',epoch:0,wid:world.id})
   session.command(seat('player'),{t:'turn',epoch:0,pc:'hero',wid:world.id,rot:74})
  }""")
        assert host.evaluate(
            "still===JSON.stringify(world)&&session.markers.length===1"
        )
        assert dm.evaluate("session.setPaused(true)")
        host.wait_for_function("session.pausedBy==='dm guest'")
        assert host.evaluate("session.setPaused(false)")
        dm.wait_for_function("session.active&&session.statusEpoch===4")
        print(
            "Player requests, DM and host control, late join, frozen commands and pending turns passed"
        )
        assert dm.evaluate("alter('items','hero',{x:1,baseWidth:2,baseDepth:3})")
        host.wait_for_function("hero().x===1&&hero().baseDepth===3")
        dm.wait_for_function("session.canUndo")
        assert player.evaluate("session.turn('hero',112)")
        host.wait_for_function("hero().rot===112")
        assert host.evaluate("!log.at(-1).record")
        assert dm.evaluate("session.liveUndo()")
        host.wait_for_function("hero().x===0")
        assert host.evaluate(
            "hero().rot===112&&hero().note==='Host only'&&!hero().baseWidth"
        )
        dm.wait_for_function("session.canRedo")
        assert dm.evaluate("session.liveUndo(false)")
        host.wait_for_function("hero().x===1&&hero().rot===112")
        dm.wait_for_function("!session.canRedo")
        assert dm.evaluate("alter('items','chest',null)")
        host.wait_for_function("!world.items.some(i=>i.id==='chest')")
        dm.wait_for_function("!session.remote.items.some(i=>i.id==='chest')")
        assert dm.evaluate("session.liveUndo()")
        host.wait_for_function(
            "world.items.find(i=>i.id==='chest')?.note==='Host only'"
        )
        dm.wait_for_function("session.remote.items.some(i=>i.id==='chest')")
        assert not dm.evaluate("JSON.stringify(session.remote).includes('Host only')")
        assert host.evaluate("session.grant(seat('dm').id,{move:false})")
        dm.wait_for_function("!session.me.caps.move")
        dm.evaluate("window.prior=notes.length;session.liveUndo(false)")
        dm.wait_for_function("notes.length>prior")
        assert host.evaluate("world.items.some(i=>i.id==='chest')")
        assert host.evaluate("session.grant(seat('dm').id,{move:true})")
        dm.wait_for_function("session.me.caps.move")
        assert host.evaluate("changeHero(3)")
        dm.wait_for_function("session.remote.items.find(i=>i.id==='hero').x===3")
        dm.evaluate("window.prior=notes.length;session.liveUndo()")
        dm.wait_for_function("notes.length>prior")
        assert host.evaluate("hero().x===3")
        assert dm.evaluate("alter('cells','c-4_-4',{openBottom:true,base:-2})")
        host.wait_for_function("world.cells[0].openBottom===true")
        dm.wait_for_function("session.remote.cells[0].openBottom")
        assert dm.evaluate(
            "alter('cells','c-4_-4',{openBottom:false,openTop:true,base:2})"
        )
        host.wait_for_function("world.cells[0].openTop===true")
        assert not host.evaluate("""()=>{
   const dm=seat('dm'),scope=session.cache.get(dm.id).world
   const c=scope.cells[0],i=scope.items[0]
   return !!session.check(dm,[{bucket:'cells',id:c.id,old:c,next:{...c,openTop:'yes'}}]) ||
    !!session.check(dm,[{bucket:'items',id:i.id,old:i,next:{...i,baseDepth:33}}])
  }""")
        print(
            "Live inverse, redo, private fields, current permissions, conflicts, footprints and volume validation passed"
        )
        assert player.evaluate("""()=>{
    const remote=session.remote
    link.retry('Simulated temporary loss')
    return session.status==='inactive' && session.remote===remote &&
      !session.clearMarkers() && !mark() && !session.turn('hero',48)
  }""")
        player.wait_for_function(
            "session.active&&session.assigned==='hero'&&session.remote"
        )
        assert player.evaluate("!JSON.stringify(session.remote).includes('Host only')")
        host.evaluate("link.kick(seat('table').id)")
        table.wait_for_function("window.closedView?.revoked")
        assert table.evaluate(
            "!closedView.world&&!closedView.definitions.size&&!session.remote"
        )
        dm.evaluate("link.close()")
        assert dm.evaluate("closedView.voluntary&&!closedView.world")
        late.evaluate("link.close()")
        assert late.evaluate("closedView.voluntary&&!closedView.world")
        dimmed = join("table")
        dimmed.wait_for_function("session.remote.items.some(i=>i.id==='hero')")
        assert host.evaluate("session.table('party',true)")
        dimmed.wait_for_function("session.blackout&&!session.remote.items.length")
        assert host.evaluate("session.setPaused(true)")
        player.wait_for_function("session.paused")
        for guest in [player, dimmed]:
            assert guest.evaluate("""()=>{
              link.retry('Loss in a paused session')
              session.receive({t:'status',id:session.me.id,status:'active',epoch:session.statusEpoch})
              return session.status==='inactive' && !session.active
            }""")
            guest.wait_for_function("link.connected&&session.paused")
        assert dimmed.evaluate(
            "session.blackout&&!session.remote.items.length&&!session.received.size"
        )
        assert player.evaluate("session.assigned==='hero'&&!mark()")
        host.evaluate("link.close()")
        player.wait_for_function("window.closedView?.world")
        dimmed.wait_for_function("window.closedView&&!window.closedView.world")
        assert player.evaluate("""closedView.role==='player'&&closedView.seat.pc==='hero'&&
    !JSON.stringify(closedView.world).includes('Host only')&&!closedView.world.items.some(i=>i.id==='trap')&&
    !session.remote&&!session.me""")
        print(
            "Temporary drop, automatic reconnect, no retained view after removal and filtered inactive snapshot passed"
        )
        host.evaluate("valley(); link.open('host')")
        host.select_option("#tv-link-method", "browser")
        host.click("#tv-link-start")
        code = host.evaluate("link.code")
        large = join("dm")
        assert large.evaluate(
            "session.remote.cells.length===10000&&session.remote.items.length>=5000"
        )
        assert host.evaluate(
            "session.grant(seat('dm').id,{build:true,publish:true,move:false})"
        )
        large.wait_for_function("session.me.caps.publish")
        assert host.evaluate("session.setPaused(true)")
        large.wait_for_function("session.paused")
        assert large.evaluate("session.setPaused(false)")
        large.wait_for_function("session.active")
        assert large.evaluate("""()=>{
          const ops=session.remote.cells.map(old=>({bucket:'cells',id:old.id,old,next:{...old,color:'#A3395A'}}))
          return session.edit(ops,'Paint 10,000 tiles')
        }""")
        host.wait_for_function("world.cells.every(c=>c.color==='#A3395A')")
        large.wait_for_function(
            "session.canUndo&&session.remote.cells.every(c=>c.color==='#A3395A')"
        )
        assert large.evaluate("session.liveUndo()")
        host.wait_for_function("world.cells.every(c=>c.color!=='#A3395A')")
        large.wait_for_function(
            "session.canRedo&&session.remote.cells.every(c=>c.color!=='#A3395A')"
        )
        assert large.evaluate("""()=>{
          const next={id:'testchest',asset:'chest',role:'object',x:0,y:1,z:0,rot:0,scale:1}
          return session.edit([{bucket:'items',id:next.id,old:null,next}],'Add a chest')
        }""")
        large.wait_for_function(
            "session.canUndo&&session.remote.items.some(i=>i.id==='testchest')"
        )
        assert large.evaluate("session.liveUndo()")
        host.wait_for_function("world.items.every(i=>i.id!=='testchest')")
        large.wait_for_function(
            "session.canRedo&&session.remote.items.every(i=>i.id!=='testchest')"
        )
        print("10,000 tile snapshot and shared paint/undo passed")
        assert not errors, errors
    finally:
        browser.close()
    print("PASS")
