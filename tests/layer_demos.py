"""Verify the layer demonstrations as authored geometry and as player scenes."""
from testbase import base, launch, route, sync_playwright


def serve(req):
    if req.request.url == base:
        req.fulfill(content_type="text/html", body="<!doctype html><title>Layer demos</title>")
    else:
        route(req)


with sync_playwright() as pw:
    b = launch(pw)
    context = b.new_context(service_workers="block")
    context.route("**/*", serve)
    p = context.new_page()
    p.goto(base)
    checks = p.evaluate("""async () => {
      const { arenas, largeWorldIndex, createWorld, sightWorld, validBounds,
        lowerBound, supportingSurface } = await import('./world.js')
      const { catalogue } = await import('./models.js')
      const { fitFootprint, footprintIndex } = await import('./footprints.js')
      const { strata } = await import('./strata.js')
      const { floorsFor, roomHeight, hideAbove } = await import('./floors.js')
      const { hostedEncounter } = await import('./encounter.js')
      const defs = new Map(catalogue.map(d => [d.id,d]))
      const get = id => defs.get(id)
      const assert = (ok, description) => { if (!ok) throw Error(description) }
      assert(arenas[largeWorldIndex][0] === 'Copperleaf Valley', 'Copperleaf index')
      assert(arenas[largeWorldIndex+1][0] === 'Deep Mountain', 'Deep Mountain index')

      // Cross every matching pair of ramp edges, counting a half-height step
      // as traversable. This checks the floor geometry, independent of doors.
      function route(grid,start) {
        const found = new Set([start]), queue = [start]
        for (const a of queue) for (const [x,z] of [[0,1],[0,-1],[1,0],[-1,0]]) {
          const ex=a.c.x+x/2, ez=a.c.z+z/2
          for (const b of grid.at(a.c.x+x,a.c.z+z)) {
            if (found.has(b)) continue
            const first=supportingSurface(a.c,ex,ez), next=supportingSurface(b.c,ex,ez)
            if (Math.abs(first-next)>.501 || Math.min(a.hi,b.hi)-Math.max(first,next)<1.2) continue
            found.add(b)
            queue.push(b)
          }
        }
        return found
      }
      const report = []
      for(const [index,levels] of [[46,[-2,0,2,4]],[47,[-6,-3,0,5]],[48,[-4,0,4]]]) {
        const w = createWorld(index)
        const actors=w.items.filter(i=>i.role!=='object')
        const party=actors.filter(i=>i.role==='pc')
        const ids = new Set([...w.cells,...w.items].map(i=>i.id))
        assert(ids.size===w.cells.length+w.items.length,'Duplicate ID in '+w.name)
        const indexer=footprintIndex(w,get), grid=strata(w)
        const visible=sightWorld(w,get)
        const walk=route(grid,grid.find(party[0]))
        assert(party.length>=2 && visible.items.some(i=>i.role==='pc'),w.name+' missing party')
        assert(hostedEncounter(w).order.length===actors.length,w.name+' incomplete encounter')
        for (const c of w.cells) {
          assert(validBounds(c),c.id+' invalid solid')
          for (const id of [c.mat,...Object.values(c.faces||{}),...(c.liquid?[c.liquid]:[])]) {
            assert(get(id)?.kind==='terrain',c.id+' missing material '+id)
          }
        }
        for (const col of grid.columns.values()) for (let j=1;j<col.length;j++) {
          const c=col[j-1]
          const top=c.y+Math.max(0,...(c.corners||[]))
          assert(top<=lowerBound(col[j]),'Overlapping solids at '+c.id)
        }
        for (const i of w.items) {
          assert(get(i.asset),i.id+' missing model')
          const check=fitFootprint(w,i,get,indexer)
          assert(check.ok,i.id+' '+check.message)
        }
        const stops=floorsFor(w).map(row=>row.y)
        for (const h of levels) assert(stops.includes(h),w.name+' missing floor '+h)
        for (const i of actors) {
          const current=roomHeight(w,i)
          assert(walk.has(grid.find(i)),i.id+' has no continuous route from entrance')
          assert(hideAbove(w,current).items.some(actor=>actor.id===i.id),i.id+' missing from own floor')
          if(current!==roomHeight(w,party[0])) {
            assert(!visible.items.some(actor=>actor.id===i.id),i.id+' visible outside party floor')
          }
        }
        if (index===48) {
          const echo=actors.find(i=>i.id==='needle-echo')
          assert(echo.y===5&&roomHeight(w,echo)===4,'Flying bat lost its gallery')
          assert(!hideAbove(w,0).items.some(i=>i===echo),'Upper crossing not concealed')
          for (const [x,z] of [[0,9],[0,-10],[5,0]]) {
            assert(grid.at(x,z).length>=3,'Incomplete crossing at '+x+','+z)
          }
        }
        report.push([w.name,w.cells.length,w.items.length,stops])
      }
      return report
    }""")
    print("PASS · floor routes, headroom, models, reservations, public sight and floors", checks)
    b.close()
