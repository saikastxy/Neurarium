import { regions } from './knowledge.js'

// A deep marker may still sit on a fold of the cortex (e.g. A1 or insula).
// Use a separate mesh only for structures represented by the volume atlas.
// Small sites such as SC, VN and STN are approximate anchors on a larger parent
// structure. The radii are display parameters in mm, not activation estimates.
const parts = {
  HPC: ['hippocampus'], Amy: ['amygdala'], Put: ['putamen'],
  VS: ['accumbens', 'putamen'], STN: ['ventralDC'],
  SC: ['brainstem'], VN: ['brainstem'], Cb: ['cerebellum'],
}
const radii = {
  V1: 16, A1: 13, S2: 11, aIns: 14, pIns: 13, OP2: 11, Pir: 10,
  HPC: 14, Amy: 11, Put: 13, VS: 9, STN: 7, SC: 7, VN: 8, Cb: 26,
}

// Desikan–Killiany numbers from assets/atlas/index.json. Keep neighboring
// sensorimotor banks separate. Many other functions span several gyri.
const parcels = {
  M1: [24], M1face: [24], M1leg: [24, 17], S1: [22], A1: [34],
  aIns: [35], pIns: [35], V1: [21], SPL: [29], STG: [30], MTG: [15],
  IFG: [18, 19, 20], rIFG: [18, 19, 20], OFC: [12, 14], dACC: [2, 26],
  FFA: [7],
}

// Positions and labels are static. Cache only affected vertices for each region
// so that toggling tags and changing focus need no new full-surface scans.
const cache = new WeakMap()
const nearest = new WeakMap()
function patch({ geo, labels }, id) {
  let patches = cache.get(geo)
  if (!patches) cache.set(geo, patches = new Map())
  if (patches.has(id)) return patches.get(id)
  const { xyz: [x, y, z], bilateral } = regions[id]
  const pos = geo.attributes.position.array
  const radius2 = (radii[id] ?? 14) ** 2
  const allowed = parcels[id]
  const indices = [], values = [], distances = []
  for (let i = 0, j = 0; i < pos.length; i += 3, j++) {
    const dx = bilateral ? Math.abs(pos[i]) - Math.abs(x) : pos[i] - x
    if (dx * dx >= radius2) continue
    const dy = pos[i + 1] - y, dz = pos[i + 2] - z
    const d2 = dx * dx + dy * dy + dz * dz
    if (d2 >= radius2) continue
    const code = labels[j]
    if (code === 0 || code === 36 || (allowed && !allowed.includes(code))) continue
    indices.push(j)
    values.push(Math.min(1, 1.32 * (1 - d2 / radius2)))
    distances.push(d2)
  }
  const result = {
    indices: Uint32Array.from(indices), values: Float32Array.from(values), distances: Float32Array.from(distances),
  }
  patches.set(id, result)
  return result
}

function rgb(value) {
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffea30'
  const color = Number.parseInt(hex.slice(1), 16)
  return [color >> 16, (color >> 8) & 255, color & 255]
}

export function applyHeat(meshes, ids, path = [], focus = null, colors = {}) {
  const selected = ids.map(id => ({
    id, targets: parts[id] ?? ['lh', 'rh'], color: rgb(colors[id]),
    weight: focus ? (id === focus ? 1 : .54) : (path.length && !path.includes(id) ? .66 : 1),
  }))
  for (const mesh of meshes) {
    const { heat, heatColor } = mesh.geo.attributes
    const dst = heat.array
    const tint = heatColor.array
    dst.fill(0)
    tint.fill(0)
    let distance = nearest.get(mesh.geo)
    if (!distance) nearest.set(mesh.geo, distance = new Float32Array(dst.length))
    for (const { id, targets, color, weight } of selected) {
      if (!targets.includes(mesh.p.id)) continue
      const { indices, values, distances } = patch(mesh, id)
      for (let i = 0; i < indices.length; i++) {
        const v = indices[i]
        const strength = Math.fround(values[i] * weight)
        // Nearby patches can both have saturated cores. Break equal-strength
        // ties by distance to the anchor rather than order of selection.
        if (strength < dst[v] || (strength === dst[v] && distances[i] >= distance[v])) continue
        dst[v] = strength
        distance[v] = distances[i]
        tint[3 * v] = color[0]
        tint[3 * v + 1] = color[1]
        tint[3 * v + 2] = color[2]
      }
    }
    heat.needsUpdate = true
    heatColor.needsUpdate = true
  }
}
