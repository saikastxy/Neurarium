import { regions } from './knowledge.js'

export function newPalette() {
  return {
    mode: 'solid', solid: '#ffea30', start: '#ffea30', end: '#ff674f', nodes: {},
    lineMode: 'follow', line: '#ffea30', segments: {},
  }
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const isRegion = id => Object.hasOwn(regions, id)

export function sanitizePalette(input) {
  const palette = newPalette()
  if (!isRecord(input)) return palette
  if (['solid', 'gradient', 'custom'].includes(input.mode)) palette.mode = input.mode
  if (['follow', 'solid', 'custom'].includes(input.lineMode)) palette.lineMode = input.lineMode
  for (const key of ['solid', 'start', 'end', 'line']) {
    if (isColor(input[key])) palette[key] = input[key].toLowerCase()
  }
  for (const key of ['nodes', 'segments']) {
    if (!isRecord(input[key])) continue
    for (const [id, color] of Object.entries(input[key])) {
      const parts = id.split('>')
      if (parts.length !== (key === 'nodes' ? 1 : 2) || !parts.every(isRegion)) continue
      if (parts[0] !== parts[1] && isColor(color)) palette[key][id] = color.toLowerCase()
    }
  }
  return palette
}

// Oklab is a linear transform of cube-root LMS. Interpolating here gives
// the same result without multiplying by the last matrix and its inverse.
function cubeRootLMS(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  })
  return [
    Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b),
    Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b),
    Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b),
  ]
}

function channel(linear) {
  const value = linear <= .0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - .055
  return Math.round(255 * Math.max(0, Math.min(1, value))).toString(16).padStart(2, '0')
}

function interpolate(from, to, t) {
  const [l, m, s] = from.map((v, i) => (v + (to[i] - v) * t) ** 3)
  return '#' + channel(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s)
    + channel(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s)
    + channel(-.0041960863 * l - .7034186147 * m + 1.7076147010 * s)
}

export function paletteFor(palette, ids = [], path = []) {
  const { mode, solid, start, end, nodes, lineMode, line, segments } = sanitizePalette(palette)
  const colors = Object.fromEntries(ids.map(id => [id, mode === 'custom' ? nodes[id] ?? solid : solid]))
  if (mode === 'gradient') {
    const sequence = path.length ? path : ids
    const from = cubeRootLMS(start), to = cubeRootLMS(end)
    sequence.forEach((id, i) => {
      colors[id] = interpolate(from, to, i / Math.max(1, sequence.length - 1))
    })
  }
  const lines = path.slice(1).map((to, i) => {
    const from = path[i]
    const override = lineMode === 'custom' ? segments[from + '>' + to] : lineMode === 'solid' ? line : null
    return override ? [override, override] : [colors[from], colors[to]]
  })
  return { colors, lines }
}
