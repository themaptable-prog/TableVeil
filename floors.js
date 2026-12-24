// A floor is a landing and the air between it and its next ceiling. This
// index only ever sees the same, already filtered map as the renderer.
import { strata } from './strata.js'
import { lowerBound, upperBound } from './volume.js'

const cache = new WeakMap()
const epsilon = 0.025
const round = (v) => Math.round(v * 1000) / 1000
const flat = (c) => !c.slope && (!c.corners || Math.max(...c.corners) - Math.min(...c.corners) < 0.04)
const cover = (c) => ['roof', 'ceiling', 'awning'].includes(c.cover)
const around = [1, -1, 65536, -65536]

function survey(w) {
  const grid = strata(w)
  if (cache.has(grid)) return cache.get(grid)
  // Flood connected patches at one elevation. Ramps still participate in
  // movement and drawing but don't contribute a stop for each stair.
  const bands = new Map(),
    landings = new Map()
  function accept(s, h, water = false) {
    const y = round(h)
    if (!Number.isFinite(y)) return
    let row = bands.get(y)
    if (!row)
      bands.set(
        y,
        (row = {
          y,
          space: s,
          patch: 0,
          inside: 0,
          authored: 0,
          wet: 0,
          tiles: new Map(),
          outdoor: 0,
          stacked: 0,
        }),
      )
    row.tiles.set(s.k, s)
    if (s.roof) row.inside++
    else row.outdoor++
    if (grid.columns.get(s.k).length > 1) row.stacked++
    if (water || s.c.liquid) row.wet++
    if (['floor', 'foundation', 'bridge'].includes(s.c.cover)) row.authored++
  }
  for (const rooms of grid.spaces.values())
    for (const s of rooms) {
      if (s.c.cutCap || cover(s.c) || s.hi - s.lo < 0.45) continue
      if (flat(s.c)) accept(s, s.lo)
      if (s.c.liquid && s.c.level > s.lo + 0.12 && s.c.level < s.hi) accept(s, s.c.level, true)
    }
  for (const row of bands.values()) {
    const seen = new Set()
    for (const [k, s] of row.tiles) {
      if (seen.has(k)) continue
      const queue = [k]
      seen.add(k)
      for (let j = 0; j < queue.length; j++)
        for (const delta of around) {
          const near = queue[j] + delta
          if (!seen.has(near) && row.tiles.has(near)) {
            seen.add(near)
            queue.push(near)
          }
        }
      if (queue.length > row.patch) {
        row.patch = queue.length
        row.space = s
      }
    }
    if (
      row.patch >= 4 ||
      row.authored ||
      row.wet >= 2 ||
      row.inside >= 2 ||
      (row.stacked && w.cells.length <= 24)
    )
      landings.set(row.y, row)
  }
  const sorted = [...landings.values()].sort((a, b) => a.y - b.y)
  // Retain deliberate interior levels, but group the natural variation on
  // an outdoor hill. A single stacked column is also a valid small map.
  const distinct = sorted.filter((row) => {
    if (row.authored || row.wet || row.inside || (row.stacked && (row.patch >= 12 || w.cells.length <= 24)))
      return true
    if (!grid.stacked && sorted.length <= 5) return true
    return row.patch >= Math.max(8, Math.min(48, w.cells.length * 0.022))
  })
  const stops = []
  for (const row of distinct) {
    const a = stops.at(-1)
    if (a && row.y - a.y < 0.88 && !row.authored && !a.authored && !row.wet && !a.wet) {
      if (row.inside * 4 + row.patch > a.inside * 4 + a.patch) stops[stops.length - 1] = row
    } else stops.push(row)
  }
  if (!stops.length && bands.size) stops.push([...bands.values()].sort((a, b) => b.patch - a.patch)[0])
  if (!stops.length) {
    const first = grid.ids.values().next().value
    if (first) stops.push({ y: round(first.lo), space: first, tiles: new Map([[first.k, first]]) })
  }
  const record = { grid, stops, cache: new Map() }
  cache.set(grid, record)
  return record
}

export function floorsFor(w) {
  return survey(w).stops
}
export function nearestFloor(stops, y) {
  return stops.reduce((best, row) => (!best || Math.abs(row.y - y) < Math.abs(best.y - y) ? row : best), null)
}
export function roomHeight(w, p) {
  if (!p) return
  const { grid, stops } = survey(w)
  const s = grid.find(p, true)
  if (!s) return nearestFloor(stops, p.y)?.y
  let h = s.lo
  if (s.c.liquid && s.c.level <= p.y + epsilon && s.c.level > s.lo) h = s.c.level
  const floor = nearestFloor(stops, h)
  return floor && Math.abs(floor.y - h) < 0.9 ? floor.y : round(h)
}

// Build a read-only drawing projection. No clipped geometry enters picking,
// movement, undo history, public sight calculations, or the saved model.
export function hideAbove(w, height, forced = new Set()) {
  if (!Number.isFinite(height)) return w
  const { grid, stops, cache: memo } = survey(w)
  const reuse = !forced.size
  let section = reuse && memo.get(height)
  const next = stops.find((r) => r.y > height + epsilon)?.y ?? Infinity
  const headroom = Math.min(2.5, Math.max(0.25, next - height - 0.1))
  if (!section) {
    const cells = []
    const keep = (c) => cells.push(c)
    for (const c of w.cells) {
      if (forced.has(c.id)) {
        keep(c)
        continue
      }
      const y = upperBound(c),
        base = lowerBound(c)
      if (base > height + epsilon || (cover(c) && y > height + epsilon)) continue
      if (y <= height + epsilon || (!flat(c) && !c.openTop && c.y < height + epsilon && y < next - epsilon)) {
        keep(c.liquid && c.level > height + epsilon ? { ...c, hideWater: true } : c)
        continue
      }
      // Retain the rock beside a cavern. A cap is always an unwalkable
      // section through a solid, and its sides retain the source material.
      const stableTop = Math.min(y, height + headroom)
      if (stableTop <= base + 0.001) continue
      keep({
        id: c.id,
        x: c.x,
        z: c.z,
        mat: c.mat || 'stone',
        base: Number.isFinite(base) ? base : height - 0.25,
        openBottom: !!c.openBottom,
        y: stableTop,
        cutCap: true,
        cutFloor: height,
      })
    }
    section = { cells }
    if (reuse) {
      // A couple of nearby stops are enough for scrubbing back and forth.
      if (memo.size >= 3) memo.delete(memo.keys().next().value)
      memo.set(height, section)
    }
  }
  const items = w.items.filter((i) => {
    if (forced.has(i.id)) return true
    if (i.y <= height + epsilon) return true
    if (cover(i)) return false
    const s = grid.find(i)
    if (!s) return i.y < Math.min(next, height + headroom) - epsilon
    // Anchor to the room, including suspended furnishings and flyers.
    // An overhead ceiling is the boundary even when another, unconnected
    // part of the world has an intermediate floor at the same elevation.
    if (s.lo > height + epsilon) return false
    if (s.c.liquid && s.c.level > height + epsilon && i.y >= s.c.level - epsilon) return false
    if (s.roof) return i.y < s.hi - epsilon
    return i.y < next - epsilon
  })
  return { ...w, cells: section.cells, items }
}
