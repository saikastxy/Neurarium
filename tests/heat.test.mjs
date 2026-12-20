import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { regions } from '../src/knowledge.js'
import { applyHeat } from '../src/heat.js'

function atlas(file) {
  return readFileSync(new URL('../assets/atlas/' + file, import.meta.url))
}
const { parts } = JSON.parse(atlas('index.json'))
const meshes = parts.map(p => {
  const raw = atlas(p.file)
  const position = new Float32Array(raw.buffer, raw.byteOffset, p.vertices * 3)
  const heat = new Float32Array(p.vertices)
  const heatColor = new Uint8Array(p.vertices * 3)
  return {
    p, labels: atlas(p.labels),
    geo: { attributes: { position: { array: position }, heat: { array: heat }, heatColor: { array: heatColor } } },
  }
})

function active(id) {
  applyHeat(meshes, [id])
  const parts = new Set(), codes = new Set(), sides = [0, 0]
  for (const { geo, p, labels } of meshes) {
    const { heat, position } = geo.attributes
    assert.equal(heat.needsUpdate, true)
    for (let i = 0; i < heat.array.length; i++) {
      const value = heat.array[i]
      if (value === 0) continue
      assert(value > 0 && value <= 1, id)
      parts.add(p.id)
      codes.add(labels[i])
      if (value >= .8) sides[+(position.array[i * 3] >= 0)]++
    }
  }
  return { parts, codes, sides }
}

test('all functional anchors produce clear highlights on the expected side(s)', () => {
  for (const [id, { xyz, bilateral }] of Object.entries(regions)) {
    const { sides, codes } = active(id)
    assert(!codes.has(0) && !codes.has(36), id)
    for (const sign of [-1, 1]) {
      const count = sides[+(sign > 0)]
      if (bilateral || xyz[0] === 0 || Math.sign(xyz[0]) === sign) {
        assert(count >= 10, id + ' ' + sign + ' has only ' + count + ' strongly lit vertices')
      } else {
        assert.equal(count, 0, id)
      }
    }
  }
})

test('folded cortex, sensorimotor banks and internal targets stay on their own structures', () => {
  for (const [id, code] of Object.entries({ A1: 34, aIns: 35, pIns: 35, M1: 24, M1face: 24, S1: 22 })) {
    const { parts, codes } = active(id)
    assert.deepEqual(parts, new Set(['lh', 'rh']), id)
    assert.deepEqual(codes, new Set([code]), id)
  }
  for (const [id, target] of Object.entries({
    HPC: 'hippocampus', Amy: 'amygdala', Cb: 'cerebellum', VN: 'brainstem',
    SC: 'brainstem', STN: 'ventralDC', Put: 'putamen',
  })) {
    assert.deepEqual(active(id).parts, new Set([target]), id)
  }
})

test('selection, pathway, focus, and clear update existing buffers without stale highlights', () => {
  const peak = id => meshes.find(m => m.p.id === id).geo.attributes.heat.array.reduce((x, y) => Math.max(x, y), 0)
  applyHeat(meshes, ['HPC', 'Amy'], ['HPC'])
  assert.equal(peak('hippocampus'), 1)
  assert(peak('amygdala') > .49 && peak('amygdala') < 1)
  applyHeat(meshes, ['HPC', 'Amy'], ['HPC'], 'Amy')
  assert.equal(peak('amygdala'), 1)
  assert(peak('hippocampus') > .49 && peak('hippocampus') < 1)
  applyHeat(meshes, [])
  for (const { p } of meshes) assert.equal(peak(p.id), 0)
})

test('individual pathway colors include black, white, gradient steps and a fallback', () => {
  const route = ['V1', 'M1', 'S1', 'A1', 'HPC', 'Amy']
  const palette = { V1: '#000000', M1: '#ffffff', S1: '#46E2FF', A1: '#a254d4', HPC: '#ff304b' }
  applyHeat(meshes, route, route, null, palette)
  const expected = new Map([
    [21, [0, 0, 0]], [24, [255, 255, 255]], [22, [70, 226, 255]],
    [34, [162, 84, 212]], [43, [255, 48, 75]], [44, [255, 234, 48]],
  ])
  for (const { geo, labels } of meshes) {
    const { heatColor, heat } = geo.attributes
    assert.equal(heatColor.needsUpdate, true)
    for (let i = 0; i < labels.length; i++) {
      if (heat.array[i] < .8 || !expected.has(labels[i])) continue
      assert.deepEqual([...heatColor.array.subarray(3*i, 3*i+3)], expected.get(labels[i]))
      expected.delete(labels[i])
    }
  }
  assert.equal(expected.size, 0)
  applyHeat(meshes, [])
  for (const { geo } of meshes) assert.equal(geo.attributes.heatColor.array.some(Boolean), false)
})

test('overlap uses the nearest anchor for equally strong cores and respects focus', () => {
  const attributes = {
    position: { array: new Float32Array([-28, -7, 56, -28, -7, 58]) },
    heat: { array: new Float32Array(2) },
    heatColor: { array: new Uint8Array(6) },
  }
  const pair = [{ p: { id: 'lh' }, labels: [24, 24], geo: { attributes } }]
  const colors = { FEF: '#00ff00', PMd: '#0000ff' }
  for (const ids of [['FEF', 'PMd'], ['PMd', 'FEF']]) {
    applyHeat(pair, ids, [], null, colors)
    assert.deepEqual([...attributes.heatColor.array], [0, 255, 0, 0, 0, 255])
    applyHeat(pair, ids, [], 'PMd', colors)
    assert.deepEqual([...attributes.heatColor.array], [0, 0, 255, 0, 0, 255])
  }
})
