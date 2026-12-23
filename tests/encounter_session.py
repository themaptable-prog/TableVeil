"""Run five real browser tabs over the local TableVeil transport.

Check player readiness, co-DM advance, secret turns, public TV and pause.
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
world.items = [{...pc('foe',3,1),role:'monster',asset:'wolf'}, pc('first', -2, 1), pc('second', -1, 2), {...pc('hidden', 3, 3), private:true}]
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


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 370, "height": 790}, is_mobile=True, has_touch=True
    )
    context.route("**/*", serve)
    context.set_default_timeout(20000)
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
    assert host.evaluate("""()=>session.encounterCommand({wid:world.id,op:'add',v:0,ids:['first','hidden','foe','second']})""")
    assert host.evaluate("""()=>session.encounterCommand({wid:world.id,op:'start',v:1})""")
    for client in [dm,player,other,table]:
        client.wait_for_function("session.encounter?.current==='first'")
        assert client.evaluate("!JSON.stringify(session.encounter).includes('hidden')")
    assert player.evaluate("session.encounterCommand({op:'ready',ticket:session.encounter.ticket})")
    host.wait_for_function("world.encounter.ready")
    dm.wait_for_function("session.encounter.ready")
    assert dm.evaluate("session.encounterCommand({op:'advance',v:session.encounter.v})")
    host.wait_for_function("world.encounter.current==='hidden'")
    for client in [dm,player,other,table]:
        client.wait_for_function("session.encounter.current===null")
        assert client.evaluate("!JSON.stringify(session.encounter).includes('hidden')")
    assert host.evaluate("session.encounterCommand({op:'advance',wid:world.id,v:world.encounter.v})")
    player.wait_for_function("session.encounter.current==='foe'")
    assert host.evaluate("session.setPaused(true)")
    player.wait_for_function("session.paused")
    assert not player.evaluate("session.encounterCommand({op:'advance'})")
    assert not errors,errors
    print('PASS · Player readiness, DM advance, hidden turn, TV and pause in five tabs')
    browser.close()
