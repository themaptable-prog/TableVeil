// Camera clipping runs on the already-authorised scene only. A 4× area
// doubles each linear dimension, independent of zoom and device resolution.
const baseRadius = 2.1
export function cutRadius(area) {
  return baseRadius * Math.sqrt(Number.isFinite(area) ? Math.max(1, Math.min(16, area)) : 4)
}

// The original cone included a half-cell diagonal for square grid coverage.
// Scale that margin too, with one extra boundary cell at expanded settings.
// This rounds the aperture outwards when the circular edge falls between
// centres. The original 1× cutoff remains unchanged.
export function cutPadding(radius) {
  const factor = Math.max(1, radius / baseRadius)
  return 0.71 * (factor + Math.min(1, factor - 1))
}

// An oblique view along a street must not strip the upper floors or the
// facade from a house on the far side of it. Overhead views have no rear.
// Explicit building cutaways are handled as whole groups in CoverLayers.
export function behindBuilding(row, along, span, dy, start) {
  return row.building && span > dy * dy * 0.025 && along < start * span + 0.5 * Math.sqrt(span)
}

// The precise camera ray still handles a direct obstruction. This additional
// pass covers neighbours that overlap the surrounding view. Use the model's
// actual vertical bounds and its live transform so a moving piece does not
// leave an invisible hit target at its old location. Shared by both renderers.
export function sceneryWindow(pt, eye, radius) {
  if (radius <= baseRadius) return null
  const dx = eye.x - pt.x,
    dy = eye.y - pt.y,
    dz = eye.z - pt.z
  if (dy <= 0.01) return null
  const span = dx * dx + dz * dz
  const halfGrid = cutPadding(radius)
  const factor = radius / baseRadius
  const front = Math.sqrt(span) * 0.35
  const pinned = pt.cellId != null || pt.itemId != null || pt.id != null
  return (item, pos, scale, bounds) => {
    if (item.role && item.role !== 'object') return false
    const top = pos.y + bounds.max.y * scale - pt.y
    const bottom = pos.y + bounds.min.y * scale - pt.y
    if (top <= 0.08 || bottom >= dy) return false
    const x = pos.x - pt.x,
      z = pos.z - pt.z
    const along = x * dx + z * dz
    const overhead = bottom > 0.35
    // Keep the entrance tappable when simply panning past a building.
    // A chosen point inside still opens up the surrounding facade.
    if (!pinned && !overhead && item.building) return false
    // Keep furnishings and anything behind the active square available.
    // On a vertical view, only raised cover can obscure the floor around
    // the target. At an angle, tall foreground scenery can also block it.
    if (!overhead && (top < (pinned ? 1.06 : 1.55) || along <= front || span < dy * dy * 0.025)) return false
    const start = Math.max(0, bottom / dy)
    if (behindBuilding(item, along, span, dy, start)) return false
    const end = Math.min(1, top / dy)
    const t = span > 1e-8 ? Math.max(start, Math.min(end, along / span)) : start
    // At 1× a piece is checked against the exact centre ray alone. Blend
    // into the wider area over the first two settings, then keep scaling.
    const reach = Math.min(1, factor - 1) * (overhead ? radius * (1 - t) + halfGrid : 0.71 * factor * (1 - t))
    return (x - dx * t) ** 2 + (z - dz * t) ** 2 <= reach * reach
  }
}
