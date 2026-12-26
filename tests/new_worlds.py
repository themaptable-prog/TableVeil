"""Trace routes from the party through every building and dungeon floor using Node."""
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parent.parent
checks = r"""
import assert from 'node:assert/strict'
import { arenas, createWorld, supportingSurface, validBounds } from './world.js'
import { strata } from './strata.js'
import { floorsFor, hideAbove } from './floors.js'
import { footprintIndex, fitFootprint } from './footprints.js'
import { catalogue } from './models.js'
const defs = new Map(catalogue.map((d) => [d.id, d]))
function walk(w, g, start) {
  const panels = new Set(),
    solid = new Set()
  for (const i of w.items) {
    if (i.cover === 'wall') panels.add([i.x, i.z, i.y].join(':'))
    if (i.name === 'City wall' || i.name === 'Keep curtain') solid.add([i.x, i.z, i.y].join(':'))
  }
  const seen = new Set([start]),
    queue = [start]
  for (const a of queue)
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = a.c.x + dx,
        z = a.c.z + dz
      for (const b of g.at(x, z)) {
        if (seen.has(b)) continue
        const ex = x - dx / 2,
          ez = z - dz / 2
        const ay = supportingSurface(a.c, ex, ez),
          by = supportingSurface(b.c, ex, ez)
        if (
          Math.abs(ay - by) > 0.501 ||
          Math.min(a.hi, b.hi) - Math.max(ay, by) < 1.2 ||
          panels.has([ex, ez, ay].join(':')) ||
          panels.has([ex, ez, by].join(':')) ||
          solid.has([x, z, b.lo].join(':'))
        )
          continue
        queue.push(b)
        seen.add(b)
      }
    }
  return seen
}
for (const title of ['Aldermere', 'The Eightfold Gate', 'Vesper-on-the-Weir']) {
  const w = createWorld(arenas.findIndex((a) => a[0] === title)),
    g = strata(w)
  const ids = new Set()
  for (const row of [...w.cells, ...w.items]) {
    assert.match(row.id, /^[a-zA-Z0-9_.:-]+$/)
    assert(!ids.has(row.id))
    ids.add(row.id)
    for (const id of [row.asset, row.mat, row.liquid, ...Object.values(row.faces || {})].filter(Boolean))
      assert(defs.has(id), 'Unknown asset ' + id)
  }
  for (const c of w.cells) assert(validBounds(c), c.id)
  for (const col of g.columns.values())
    for (let i = 1; i < col.length; i++)
      assert(
        col[i - 1].y + Math.max(0, ...(col[i - 1].corners || [])) <= col[i].base + 0.001,
        'Overlapping rock ' + col[i].id,
      )
  const start = w.items.find((i) => i.role === 'pc')
  const reachable = walk(w, g, g.find(start))
  const get = id => defs.get(id)
  const reservations = footprintIndex(w, get)
  for (const i of w.items.filter(v => v.role !== 'object')) {
    assert(reachable.has(g.find(i)), 'Unreachable resident ' + i.name)
    assert(fitFootprint(w, i, get, reservations).ok, 'Occupied starting position for ' + i.name)
  }
  if (title === 'The Eightfold Gate') {
    for (let l = 0; l < 8; l++) {
      const names = new Set(),
        stop = -4 * l
      assert(
        floorsFor(w).some((f) => f.y === stop),
        'Missing floor ' + l,
      )
      for (let col = 0; col < 4; col++)
        for (let row = 0; row < 4; row++) {
          const room = g.find({ x: -21 + 14 * col, z: -18 + 12 * row, y: stop })
          assert(room && reachable.has(room), 'Unreachable dungeon room ' + [l, col, row])
          assert(room.roof && room.hi - stop >= 2.8)
          names.add(room.c.building)
        }
      assert.equal(names.size, 16)
      const cut = hideAbove(w, stop)
      assert(cut.cells.some((c) => c.cover === 'floor' && c.y === stop))
      assert(!cut.cells.some((c) => c.cover === 'floor' && c.y > stop))
    }
    assert.equal(w.cells.filter((c) => c.building?.endsWith(' descent')).length, 7 * 2 * 8)
  } else {
    const buildings = new Set(w.cells.filter((c) => c.cover === 'roof').map((c) => c.building))
    assert.equal(buildings.size, title === 'Aldermere' ? 6 : 100)
    for (const name of buildings) {
      const slabs = w.cells.filter((c) => c.building === name && c.cover === 'floor')
      for (const storey of new Set(slabs.map((c) => c.storey))) {
        const floor = slabs.find((c) => c.storey === storey && !c.corners)
        assert(
          reachable.has(g.find({ x: floor.x, z: floor.z, y: floor.y })),
          'Unreachable ' + name + ' storey ' + storey,
        )
      }
    }
    if (title === 'Vesper-on-the-Weir') {
      assert(!w.items.some((i) => i.role === 'monster'))
      assert(w.items.filter((i) => i.role === 'npc').length >= 100)
      assert.equal([...buildings].filter((n) => n.endsWith('Watchtower')).length, 4)
    }
  }
  console.log(
    w.name,
    w.cells.length,
    'blocks,',
    w.items.length,
    'pieces and',
    reachable.size,
    'reachable surfaces',
  )
}
"""

if __name__ == "__main__":
    subprocess.run(["node", "--input-type=module"], input=checks, cwd=root, text=True, check=True)
