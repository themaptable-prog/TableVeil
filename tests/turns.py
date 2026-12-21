"""Run five real browser tabs over the local TableVeil transport.

Check assigned-only character rotation, ownership of marker removal, co-DM
placement/undo during turns, sight-filtered publications and rest intervals.
"""

from testbase import base, launch, route, sync_playwright

scene = """<!doctype html><title>TableVeil session checks</title>
<body><script type="module">
import { Session } from './sync.js'
import { Registry } from './registry.js'
import { catalogue } from './models.js'
import { createWorld, patch } from './world.js'
const reg = new Registry(catalogue)
await reg.ready
window.world = createWorld(1, 9)
const pc = (id, x, z) => ({
  id, asset: 'knight', role: 'pc', x, z, y: 0, scale: 1, rot: 48, note:'HOST ONLY'
})
world.items = [pc('first', -2, 1), pc('second', -1, 2), {...pc('hidden', 3, 3), private:true}]
window.session = new Session(reg, {
  world: () => world,
  commit: (ops) => {
    const updated = patch(world, ops)
    if (!updated) return false
    world = updated
    world.rev++
    session.publish()
    return true
  }
})
window.hero = () => world.items[0]
window.seat = role => [...session.members.values()].find(m=>m.role===role)
window.marker = () => {
  const pc = session.assigned
  const target = session.remote.items.find(i=>i.id===pc)
  return session.mark({pc,type:'Attack',target})
}
window.link = session.link
link.open('auto')
</script></body>"""


def serve(request):
    if request.request.url == base:
        request.fulfill(content_type="text/html", body=scene)
    else:
        route(request)


def check_timing(page):
    page.evaluate("""async () => {
        const { SpinLimiter, heading }=await import('./spin.js')
        const check = (ok, msg) => { if (!ok) throw new Error(msg) }
        const server = new SpinLimiter(false)
        const dial = new SpinLimiter()
        let rot=0, client=0
        for(let n=0;n<100;n++) {
          rot=server.turn(rot,n*30,n*100)
          client=dial.turn(client,n*30,n*100)
        }
        check(!server.slow&&!dial.slow,'First ten seconds of turning are free')
        const old=rot
        for(let n=100;n<150;n++) {
          const at=n*100+(n%2)
          const updated=server.turn(rot,n*30,at)
          check(server.slow&&Math.abs(heading(updated-rot+180)-180)<=6.07, 'Host rate')
          rot=updated
          const c=dial.turn(client,n*30,at)
          check(dial.slow&&Math.abs(heading(c-client+180)-180)<=6.07, 'Dial rate')
          client=c
        }
        check(Math.abs(heading(client-old)-300)<.1,'Dial continues the same way after crossing zero')
        server.turn(rot,15,44900)
        check(server.slow, '29.999 seconds idle is too short')
        check(server.turn(rot,180,74901)===180&&!server.slow&&server.remaining===5000, 'Half recovery')
        for(let n=0;n<51;n++)rot=server.turn(rot,n*30,74901+n*100)
        check(server.slow,'Partial burst expires')
        check(server.turn(rot,270,140000)===270&&!server.slow&&server.remaining===10000,'Full recovery')
    }""")


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 370, "height": 790}, is_mobile=True, has_touch=True
    )
    context.route("**/*", serve)
    context.set_default_timeout(15000)
    errors = []

    def page(fragment=""):
        tab = context.new_page()
        tab.on("pageerror", lambda err: errors.append(str(err)))
        tab.goto(base + fragment)
        tab.wait_for_function("!!window.link")
        return tab

    host = page()
    host.evaluate("link.open('host')")
    host.select_option("#tv-link-method", "browser")
    host.click("#tv-link-start")
    code = host.evaluate("link.code")

    def join(role):
        guest = page("#join=" + code)
        guest.fill("#tv-link-name", "Guest " + role)
        guest.select_option("#tv-link-role", role)
        guest.click("#tv-link-connect")
        host.click(".tv-link-approve")
        guest.wait_for_function("link.connected && session.sequence>=1")
        return guest

    dm = join("dm")
    player = join("player")
    table = join("table")
    other = join("player")
    for user, hero in [(player, "first"), (other, "second")]:
        assert host.evaluate(
            "pair=>session.assign(...pair)", [user.evaluate("session.me.id"), hero]
        )
        user.wait_for_function("session.assigned && session.remote")
    host.evaluate("""() => {
        session.grant(seat('dm').id,{publish:true,move:true,tv:true,build:true})
        window.before=JSON.stringify({...hero(),rot:null})
    }""")
    dm.wait_for_function("session.me.caps.publish")
    dm.evaluate("""() => {
        window.original=structuredClone(session.remote.items.find(i=>i.id==='first'))
        window.updated={...original,x:original.x+1}
    }""")
    check_timing(host)
    assert player.evaluate("!session.turn('second',150)&&!session.turn('first',NaN)")
    assert dm.evaluate("!session.turn('first',90)")
    host.evaluate("""() => {
       const guest=seat('player')
       session.command(guest,{t:'turn',wid:world.id,pc:'second',rot:10})
       session.command(guest,{t:'turn',wid:world.id,pc:'first',rot:NaN})
       session.command(guest,{t:'turn',wid:'stale',pc:'first',rot:80})
       session.command(seat('dm'),{t:'turn',wid:world.id,pc:'first',rot:40})
    }""")
    assert host.evaluate("world.items.every(i=>i.rot===48)")
    assert player.evaluate("""() => {
        for(let i=1;i<82;i++) if(!session.turn('first',i))return false
        return true
    }""")
    host.wait_for_function("hero().rot===81")
    assert host.evaluate(
        "before===JSON.stringify({...hero(),rot:null}) && world.rev<10"
    )
    for guest in [dm, player, table, other]:
        guest.wait_for_function(
            "session.remote.items.find(i=>i.id==='first')?.rot===81"
        )
        assert guest.evaluate(
            "!JSON.stringify(session.remote).includes('HOST ONLY') && !session.remote.items.some(i=>i.id==='hidden')"
        )
    # Start with a DM move from before the turn, then undo after another turn.
    assert dm.evaluate(
        "session.edit([{bucket:'items',id:original.id,old:original,next:updated}],'Place')"
    )
    host.wait_for_function("hero().x===-1&&hero().rot===81")
    assert player.evaluate("session.turn('first',270)")
    host.wait_for_function("hero().rot===270")
    assert dm.evaluate(
        "session.edit([{bucket:'items',id:original.id,old:updated,next:original}],'Undo place')"
    )
    host.wait_for_function("hero().x===-2&&hero().rot===270")
    host.evaluate("""session.command(seat('player'),{
      t:'turn',wid:world.id,pc:'first',rot:95,x:99,z:99,private:true
    })""")
    host.wait_for_function("hero().rot===95")
    assert host.evaluate("before===JSON.stringify({...hero(),rot:null})")
    # A directional lantern must recalculate sight even during rapid turns.
    host.evaluate("""() => {
      world.ambient=world.sun=0
      Object.assign(hero(),{weapon:'lantern',spread:100,range:8,on:true})
      world.items.push({id:'chest',role:'object',asset:'chest',x:1,z:1,y:0,rot:0,scale:1})
      world.rev++
      session.publish()
    }""")
    player.wait_for_function("session.remote.items.some(i=>i.id==='chest')")
    assert player.evaluate("session.turn('first',270)")
    player.wait_for_function("!session.remote.items.some(i=>i.id==='chest')")
    assert player.evaluate("session.turn('first',90)")
    player.wait_for_function("session.remote.items.some(i=>i.id==='chest')")
    host.evaluate("""() => {world.ambient=1; world.rev++; session.publish()}""")
    for weather in (
        "fireflies",
        "leaf-fall",
        "petals",
        "ashfall",
        "blizzard",
        "sandstorm",
        "spores",
        "swarming-bats",
    ):
        assert dm.evaluate(
            """next=>session.edit([{bucket:'settings',id:'weather',old:session.remote.weather,next}],'Weather')""",
            weather,
        )
        dm.wait_for_function("weather=>session.remote.weather===weather", arg=weather)
    for user in [player, other, player]:
        assert user.evaluate("marker()")
    host.wait_for_function("session.markers.length===3")
    assert host.evaluate(
        "!!session.mark({pc:'first',type:'Attention',target:hero(),start:hero()})"
    )
    player.wait_for_function("session.markers.length===2")
    other.wait_for_function("session.markers.length===1")
    assert player.evaluate("session.clearMarkers()")
    host.wait_for_function("session.markers.length===2")
    assert host.evaluate("session.markers.every(m=>m.owner!==seat('player').id)")
    assert other.evaluate("session.markers.length===1")
    assert table.evaluate("!session.clearMarkers()")
    host.evaluate("session.grant(seat('dm').id,{move:false})")
    dm.wait_for_function("!session.me.caps.move")
    assert dm.evaluate("session.clearMarkers()")
    assert dm.evaluate("session.table('party',true)")
    host.wait_for_function("session.blackout")
    assert host.evaluate("session.markers.length===2")
    host.evaluate("session.grant(seat('dm').id,{move:true})")
    dm.wait_for_function("session.me.caps.move")
    assert dm.evaluate("session.clearMarkers()")
    host.wait_for_function("!session.markers.length")
    other.wait_for_function("!session.markers.length")
    assert player.evaluate("marker()")
    host.wait_for_function("session.markers.length")
    assert host.evaluate("session.clearMarkers()")
    host.wait_for_function("!session.markers.length")
    # Queue a delayed turn, then hide the PC before the queued turn can run.
    host.evaluate("""() => {
        const turn = (rot) => session.command(seat('player'),{t:'turn',wid:world.id,pc:'first',rot})
        turn(111)
        turn(112)
        window.lastPublic = hero().rot
        hero().hidden = true
        session.publish()
    }""")
    player.wait_for_function("!session.assigned&&!session.remote")
    host.wait_for_timeout(150)
    assert host.evaluate("hero().rot===lastPublic")
    assert player.evaluate("!session.turn('first',58)")
    host.evaluate("session.reset()")
    assert host.evaluate("session.turns.size===0")
    host.evaluate("link.close()")
    for guest in [dm, player, table, other]:
        guest.wait_for_function("link.mode==='idle'&&!session.me&&!session.remote")
    assert not errors, errors
    browser.close()
    print(
        "PASS · Player turns, rate limits, co-DM undo, weather, marker ownership and assignment changes"
    )
