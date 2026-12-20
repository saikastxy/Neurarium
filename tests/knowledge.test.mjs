import { test } from 'node:test'
import assert from 'node:assert/strict'
import { regions, layers, pathways, sources } from '../src/knowledge.js'

const tags = layers.flatMap(layer => layer.groups.flatMap(group => group.tags))
const exists = s => typeof s === 'string' && s.trim().length > 0
function unique(items, label) {
  assert.ok(items.length > 0, label)
  assert.equal(items.length, new Set(items).size, label)
}

test('the four layers cover direct senses and finer cognitive tasks', () => {
  assert.deepEqual(layers.map(l => l.name), ['感知', '认知', '决策', '行为'])
  unique(tags.map(t => t.id), 'duplicate tag')
  for (const name of ['视觉','听觉','触觉','嗅觉','味觉','温觉','本体觉','前庭觉','痛觉','内感受']) {
    assert.ok(layers[0].groups.some(g => g.name === name && g.tags.length), name)
  }
  for (const name of ['空间认知','量化认知','社会认知']) {
    assert.ok(layers[1].groups.some(g => g.name === name && g.tags.length > 1), name)
  }
  for (const name of ['深度概念','垂直概念']) {
    assert.ok(layers[1].groups.find(g => g.name === '空间认知').tags.some(t => t.name === name))
  }
})

test('tag associations and representative coordinates are complete', () => {
  for (const t of tags) {
    unique(t.regions, t.name)
    assert.ok(t.regions.every(id => Object.hasOwn(regions, id)), t.name)
    assert.ok(t.keywords.length && t.keywords.every(exists), t.name)
  }
  for (const [id, r] of Object.entries(regions)) {
    assert.ok(tags.some(t => t.regions.includes(id)), id)
    assert.ok(exists(r.en) && exists(r.name))
    assert.equal(r.xyz.length, 3, id)
    assert.ok(r.xyz.every(Number.isFinite), id)
    assert.equal(typeof r.bilateral, 'boolean')
    assert.equal(typeof r.deep, 'boolean')
    if (r.bilateral) assert.ok(r.xyz[0] < 0, id)
  }
})

test('scenarios retain one tag per layer and draw only selected associations', () => {
  unique(pathways.map(p => p.id), 'duplicate scenario ID')
  unique(pathways.map(p => p.tags.join('/')), 'duplicate tag sequence')
  for (const p of pathways) {
    assert.equal(p.tags.length, layers.length)
    assert.equal(p.steps.length, layers.length)
    unique(p.nodes, p.name)
    const active = layers.map((layer, i) => {
      const t = layer.groups.flatMap(g => g.tags).find(t => t.id === p.tags[i])
      assert.ok(t, p.name + ' ' + layer.name)
      assert.equal(p.steps[i].title, t.name)
      assert.ok(exists(p.steps[i].description))
      assert.ok(t.regions.some(id => p.nodes.includes(id)), p.name + ' ' + t.name)
      return t
    })
    assert.ok(p.nodes.every(id => active.some(t => t.regions.includes(id))), p.name)
    assert.ok([p.question, p.measure, p.limitation, ...p.keywords].every(exists), p.name)
  }
})

test('each tag can lead a first-time visitor to a four-stage example', () => {
  const covered = new Set(pathways.flatMap(p => p.tags))
  assert.deepEqual(covered, new Set(tags.map(t => t.id)))
})

test('regions, tags and scenarios cite identified research sources', () => {
  for (const entry of [...tags, ...Object.values(regions), ...pathways]) {
    assert.ok(exists(entry.description), entry.name)
    unique(entry.refs, entry.name)
    for (const key of entry.refs) {
      assert.ok(Object.hasOwn(sources, key), entry.name + ' ' + key)
    }
  }
  unique(Object.values(sources).map(s => s.url), 'duplicate reference')
  for (const { title, citation, url } of Object.values(sources)) {
    assert.ok(exists(title) && exists(citation))
    assert.equal(new URL(url).protocol, 'https:')
  }
})
