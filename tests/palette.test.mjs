import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newPalette, paletteFor, sanitizePalette } from '../src/palette.js'
import { pathways } from '../src/knowledge.js'

const path = ['V1', 'V3A', 'aIPS']
const ids = ['aIPS', 'A1', 'V1', 'V3A']

test('defaults are independent and apply to all highlighted regions', () => {
  const old = newPalette()
  old.nodes.V1 = '#ffffff'
  old.segments['V1>V3A'] = '#000000'
  const palette = newPalette()
  assert.deepEqual(palette.nodes, {})
  assert.deepEqual(palette.segments, {})
  assert.deepEqual(paletteFor(palette, ids, path), {
    colors: { V1: '#ffea30', V3A: '#ffea30', aIPS: '#ffea30', A1: '#ffea30' },
    lines: [['#ffea30', '#ffea30'], ['#ffea30', '#ffea30']],
  })
})

test('Oklab gradient follows the path order and leaves unrelated highlights solid', () => {
  const palette = { mode: 'gradient', start: '#ff0000', end: '#0000ff' }
  const { colors, lines } = paletteFor(palette, ids, path)
  assert.deepEqual(colors, { V1: '#ff0000', V3A: '#8c53a2', aIPS: '#0000ff', A1: '#ffea30' })
  assert.deepEqual(lines, [['#ff0000', '#8c53a2'], ['#8c53a2', '#0000ff']])
})

test('without a route, gradient uses selection order and handles empty or single selections', () => {
  const palette = { mode: 'gradient', start: '#000000', end: '#ffffff' }
  assert.deepEqual(paletteFor(palette, path), {
    colors: { V1: '#000000', V3A: '#636363', aIPS: '#ffffff' }, lines: [],
  })
  assert.deepEqual(paletteFor(palette, ['A1'], ['A1']), { colors: { A1: '#000000' }, lines: [] })
  assert.deepEqual(paletteFor(palette, []), { colors: {}, lines: [] })
})

test('node and directed segment overrides are independent, with endpoint fallback', () => {
  const palette = {
    mode: 'custom', solid: '#222222', nodes: { V1: '#123456', aIPS: '#ff0000' },
    lineMode: 'custom', segments: { 'V1>V3A': '#ababab', 'aIPS>V3A': '#eeeeee' },
  }
  assert.deepEqual(paletteFor(palette, ids, path), {
    colors: { V1: '#123456', V3A: '#222222', aIPS: '#ff0000', A1: '#222222' },
    lines: [['#ababab', '#ababab'], ['#222222', '#ff0000']],
  })
  const fixed = { ...palette, lineMode: 'solid', line: '#333333' }
  assert.deepEqual(paletteFor(fixed, ids, path).lines, [['#333333', '#333333'], ['#333333', '#333333']])
})

test('storage accepts only known modes, region IDs, directed pairs and RGB hex colors', () => {
  for (const input of [null, undefined, [], 'bad', 0]) assert.deepEqual(sanitizePalette(input), newPalette())
  const nodes = JSON.parse('{"__proto__":"#111111","constructor":"#000000","V1":"#ABCD01","A1":"#abc","missing":"#123456"}')
  const input = {
    mode: 'other', lineMode: 'gradient', unknown: 'value', solid: 'red', line: '#AAAAAA',
    start: ['#ff0000'], end: '#12345678', nodes,
    segments: { 'A1>V1': '#BBCCDD', 'V1>V1': '#111111', 'V1>unknown': '#ffffff', 'V1>V3A>aIPS': '#111111', V1: '#111111' },
  }
  assert.deepEqual(sanitizePalette(input), {
    ...newPalette(), line: '#aaaaaa', nodes: { V1: '#abcd01' }, segments: { 'A1>V1': '#bbccdd' },
  })
})

test('every built-in pathway has distinct step colors with the default gradient', () => {
  const palette = { ...newPalette(), mode: 'gradient' }
  for (const { nodes } of pathways) {
    const { colors, lines } = paletteFor(palette, nodes, nodes)
    assert.equal(lines.length, nodes.length - 1)
    assert.equal(new Set(Object.values(colors)).size, nodes.length)
    assert.equal(colors[nodes[0]], palette.start)
    assert.equal(colors[nodes.at(-1)], palette.end)
  }
})
