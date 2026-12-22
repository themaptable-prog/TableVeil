"""Five browser seats on a million-square map, using TableVeil's actual session transport.
Run with CHROMIUM=/path/to/chrome python3 tests/atlas_session.py.
"""

from testbase import base, launch, route, sync_playwright

scene = """<!doctype html><title>TableVeil atlas session</title>
<body><script type="module">
import {Session} from './sync.js'
import {Registry} from './registry.js'
import {catalogue} from './models.js'
import {createAtlas,atlasWindow,atlasPatch,atlasStored} from './atlas.js'
const reg=new Registry(catalogue)
await reg.ready

// The host owns the generator and edits. Joining tabs have no local map.
window.notes=[]
window.accepted=[]
window.world=null
if(!location.hash){
  const atlas=createAtlas(1000)
  const pc=atlas.items.find(i=>i.name==='Bryn')
  window.hero=pc.id
  const trap={id:'private-trap',asset:'trap',role:'trap',private:true,
      x:1,y:0,z:1,rot:0,scale:1}
  world=atlasPatch(atlas,[
    {bucket:'items',id:pc.id,old:pc,next:{...pc,note:'Host eyes only'}},
    {bucket:'items',id:trap.id,old:null,next:trap},
  ])
}
window.session=new Session(reg,{
  world:()=>world,
  commit:(ops,label,author,record=true)=>{
    const next=atlasPatch(world,ops)
    if(!next)return false
    next.rev++
    world=next
    accepted.push({label,author,record})
    session.publish()
    return true
  },
  note:s=>notes.push(s),
  closed:s=>{window.closedView=s},
})
window.link=session.link
window.seat=name=>[...session.members.values()].find(m=>m.name===name)
window.grant=name=>session.grant(seat(name).id,{build:true,move:true,publish:true,tv:true})
window.here=(x,z)=>session.remote?.cells.find(c=>c.x===x&&c.z===z)
window.at=(x,z)=>session.remote?.zone?.x===x&&session.remote.zone.z===z&&!!here(x,z)
window.stored=id=>atlasStored(world.atlas,'cells',id)
window.visit=(x,z)=>{
  world=atlasWindow(world,x,z)
  session.publish()
}
window.publicOnly=()=>{
  const w=session.remote
  return !!w && !('atlas' in w) && !('seed' in w) && !('regions' in w)
      && !w.items.some(i=>i.private||i.note||i.id==='private-trap')
      && (session.me.role==='dm'||!('zone' in w))
}
window.paint=(x,z,mat)=>{
  const old=here(x,z)
  return session.edit([{bucket:'cells',id:old.id,old,next:{...old,mat}}],'Paint remote ground')
}
link.open('auto')
</script></body>"""


def serve(r):
    if r.request.url == base:
        r.fulfill(content_type="text/html", body=scene)
    else:
        route(r)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 390, "height": 820}, has_touch=True, is_mobile=True
    )
    context.set_default_timeout(20000)
    context.route("**/*", serve)
    errors = []

    def page(fragment=""):
        p = context.new_page()
        p.on("pageerror", lambda e: errors.append(e.stack))
        p.goto(base + fragment)
        p.wait_for_function("!!window.session")
        return p

    host = page()
    hero = host.evaluate("hero")
    host.evaluate("link.open('host')")
    host.select_option("#tv-link-method", "browser")
    host.click("#tv-link-start")
    code = host.evaluate("link.code")

    def join(role, name):
        p = page("#join=" + code)
        p.fill("#tv-link-name", name)
        p.select_option("#tv-link-role", role)
        p.click("#tv-link-connect")
        host.click(".tv-link-approve")
        p.wait_for_function("link.connected && session.sequence>=1")
        if role == "dm":
            assert host.evaluate("name=>grant(name)", name)
            p.wait_for_function("session.me.caps.publish")
        return p

    try:
        west = join("dm", "West")
        east = join("dm", "East")
        player = join("player", "Bryn")
        table = join("table", "TV")
        guests = (west, east, player, table)
        assert host.evaluate("session.assign(seat('Bryn').id,hero)")
        player.wait_for_function("id=>session.assigned===id", arg=hero)
        for dm in (west, east):
            dm.wait_for_function("session.remote?.zone?.size===1000&&at(0,0)")
        for p in (player, table):
            p.wait_for_function(
                "id=>session.remote?.items.some(i=>i.id===id)", arg=hero
            )
            assert p.evaluate(
                "session.remote.cells.length>0&&session.remote.cells.length<9216"
            )
            assert not p.evaluate("session.travelAtlas(300,-300)")
        for p in guests:
            assert p.evaluate("publicOnly()")
        print(
            "Only co-DMs have area controls. The recipe, sparse edits and host annotations stay private."
        )

        assert west.evaluate("session.travelAtlas(-300,300)")
        assert east.evaluate("session.travelAtlas(250,-320)")
        west.wait_for_function("at(-300,300)")
        east.wait_for_function("at(250,-320)")
        assert host.evaluate("world.atlas.x===0&&world.atlas.z===0")
        assert west.evaluate("!here(250,-320)")
        assert east.evaluate("!here(-300,300)")

        cell = west.evaluate("here(-300,300)")
        assert cell["mat"] != "rough-cobbles"
        assert west.evaluate("paint(-300,300,'rough-cobbles')")
        host.wait_for_function("id=>stored(id)?.mat==='rough-cobbles'", arg=cell["id"])
        assert host.evaluate("id=>!world.cells.some(c=>c.id===id)", cell["id"])
        west.wait_for_function("session.canUndo&&here(-300,300)?.mat==='rough-cobbles'")
        assert east.evaluate("at(250,-320)&&!session.canUndo")
        print(
            "Two independent co-DM views, published offscreen edit and host sparse registration passed"
        )

        # Observe the same square from the other seat while its author travels away.
        assert east.evaluate("session.travelAtlas(-300,300)")
        east.wait_for_function("at(-300,300)&&here(-300,300).mat==='rough-cobbles'")
        assert west.evaluate("session.travelAtlas(-450,-450)")
        west.wait_for_function("at(-450,-450)")
        assert west.evaluate("session.liveUndo()")
        host.wait_for_function("c=>stored(c.id).mat===c.mat", arg=cell)
        east.wait_for_function("c=>here(c.x,c.z)?.mat===c.mat", arg=cell)
        west.wait_for_function("session.canRedo")
        assert west.evaluate("session.liveUndo(false)")
        east.wait_for_function("here(-300,300)?.mat==='rough-cobbles'")
        host.evaluate("visit(-300,300)")
        assert host.evaluate(
            "id=>world.cells.find(c=>c.id===id).mat==='rough-cobbles'", cell["id"]
        )
        assert host.evaluate("accepted.length===3")
        assert west.evaluate("at(-450,-450)")
        print(
            "Live undo and redo across region boundaries reached the other DM and persisted for host travel"
        )

        assert host.evaluate("session.setPaused(true)")
        for p in guests:
            p.wait_for_function("session.paused")
            assert not p.evaluate("session.travelAtlas(0,0)")
        assert not west.evaluate("session.liveUndo()")
        assert not east.evaluate("paint(-300,300,'snow')")
        assert host.evaluate("session.setPaused(false)")
        for p in guests:
            p.wait_for_function("session.active")
            assert p.evaluate("publicOnly()")
        assert west.evaluate("session.travelAtlas(0,0)")
        west.wait_for_function("at(0,0)")
        for p in (player, table):
            assert p.evaluate(
                "id=>session.remote.items.some(i=>i.id===id)&&!here(-300,300)", hero
            )
        assert east.evaluate("at(-300,300)")
        assert host.evaluate(
            "world.atlas.x===-300&&world.atlas.z===300&&accepted.length===3"
        )
        print(
            "Pause and resume, restricted party views and independent co-DM return passed"
        )
        # The edit was drafted at the host's current location. Neither the
        # host nor the author needs to stay there to approve or reject it.
        assert host.evaluate("session.grant(seat('East').id,{publish:false})")
        east.wait_for_function("!session.me.caps.publish")
        assert east.evaluate("paint(-300,300,'snow')")
        host.wait_for_function("session.pending.length===1")
        assert east.evaluate("session.travelAtlas(400,410)")
        east.wait_for_function("at(400,410)")
        host.evaluate("visit(0,0)")
        assert host.evaluate("session.grant(seat('East').id,{build:false})")
        assert not host.evaluate("session.review(session.pending[0].id,true)")
        assert host.evaluate(
            "id=>stored(id).mat==='rough-cobbles'&&accepted.length===3", cell["id"]
        )
        assert host.evaluate("session.grant(seat('East').id,{build:true})")
        assert host.evaluate("session.review(session.pending[0].id,true)")
        assert host.evaluate(
            "id=>stored(id).mat==='snow'&&accepted.length===4", cell["id"]
        )
        assert east.evaluate("at(400,410)&&!here(-300,300)")
        assert west.evaluate("session.travelAtlas(-300,300)")
        west.wait_for_function("at(-300,300)&&here(-300,300).mat==='snow'")
        for p in guests:
            assert p.evaluate("publicOnly()")
        print(
            "Remote review still enforces current access after the host and author both leave the area"
        )
    finally:
        if errors:
            print("Page errors", errors)
        browser.close()
    assert not errors
