import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const entries = new Map([
  ['1', '../dist/Neurarium.app/Contents/Resources/mcp/server.cjs'],
  ['standalone', '../dist/mcp/server.cjs'],
])
const entry = fileURLToPath(new URL(entries.get(process.env.NEUROSCOPE_TEST_BUNDLED) ?? '../mcp/server.mjs', import.meta.url))

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'neurarium-mcp-'))
  const clients = []
  t.after(async () => {
    await Promise.all(clients.map(c => c.close()))
    await rm(dir, { recursive: true, force: true })
  })
  async function connect() {
    const client = new Client({ name: 'atlas-tests', version: '1.0.0' })
    clients.push(client)
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [entry], cwd: dir,
      env: { NEUROSCOPE_DATA_DIR: dir },
    }))
    const request = (name, args = {}) => client.callTool({ name, arguments: args })
    async function call(...args) {
      const result = await request(...args)
      assert(!result.isError, result.content[0].text)
      assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent)
      return result.structuredContent
    }
    async function reject(name, args, pattern = /./) {
      const result = await request(name, args)
      assert.equal(result.isError, true, name)
      assert.match(result.content[0].text, pattern)
    }
    return { client, call, reject }
  }
  return { dir, connect, ...await connect() }
}

test('stdio initialization, tool discovery, read-only Chinese atlas and pagination', async t => {
  const { dir, client, call, reject } = await fixture(t)
  assert.equal(client.getServerVersion().name, 'neurarium')
  assert.ok(client.getServerCapabilities().tools)
  const { tools } = await client.listTools()
  assert.deepEqual(tools.map(t => t.name).sort(), [
    'search_atlas','get_builtin_pathway','list_libraries','get_library','list_scenes','get_scene',
    'create_library','create_scene','update_scene','add_reference','annotate_node','annotate_edge',
    'set_layout','show_scene',
  ].sort())
  assert(tools.every(t => t.inputSchema.type === 'object' && t.annotations.openWorldHint === false))
  assert.equal(tools.find(t => t.name === 'get_scene').annotations.readOnlyHint, true)
  assert.equal(tools.find(t => t.name === 'update_scene').annotations.destructiveHint, true)
  const page = await call('search_atlas', { kind: 'regions', limit: 3 })
  assert.equal(page.regions.nextOffset, 3)
  const first = (await call('search_atlas', { query: '海马' })).regions.items[0]
  assert.equal(first.id, 'HPC')
  assert.equal(first.xyz.length, 3)
  assert(first.description)
  assert.equal((await call('search_atlas', { query: 'disparity' })).tags.items[0].id, 'disparity')
  const { pathways } = await call('search_atlas', { query: '拿杯子' })
  const { pathway, references } = await call('get_builtin_pathway', { pathwayId: pathways.items[0].id })
  assert.equal(pathway.id, 'grasp')
  assert(references.every(r => r.url.startsWith('https:')))
  await reject('get_builtin_pathway', { pathwayId: 'unknown' }, /NOT_FOUND/)
  assert.equal((await call('list_libraries')).revision, 0)
  assert.deepEqual(await readdir(dir), [])
})

const paper = {
  citation: 'Davare et al. (2010), Current Biology, 20, 176–181',
  doi: '10.1016/j.cub.2009.11.063', locator: 'Fig. 3',
  note: '作者提出的功能连接模型。',
}
const scene = {
  name: '视觉引导抓握', nodes: ['aIPS', 'PMv', 'M1'], tags: ['target', 'reach'],
  references: [paper], steps: ['', '', '准备手形', '完成抓握'],
}

test('library authoring, ordered edges, evidence, layout and display request persist across MCP clients', async t => {
  const { dir, call, connect } = await fixture(t)
  const { library } = await call('create_library', { name: '设计与抓握', expectedRevision: 0 })
  const libraryId = library.id
  const { sceneId } = await call('create_scene', { libraryId, ...scene, expectedRevision: 1 })
  const args = expectedRevision => ({ sceneId, expectedRevision })
  assert.equal((await call('get_library', { libraryId })).scenes.items[0].id, sceneId)
  assert.equal((await call('list_scenes', { query: paper.doi })).scenes.total, 1)
  await call('update_scene', { ...args(2), changes: { measure: '动作完成时间' } })
  await call('annotate_node', { ...args(3), node: 'PMv', kind: 'reported', source: 1, text: '图中列出 PMv。' })
  await call('annotate_edge', { ...args(4), from: 'aIPS', to: 'PMv', text: '可能参与手形准备。', source: 1, kind: 'inferred' })
  const layout = { PMv: { x: 0.2, y: 0.3 }, M1: { x: 1, y: 0 } }
  await call('set_layout', { ...args(5), layout })
  const second = await connect()
  const { source } = await second.call('add_reference', {
    ...args(6), reference: { citation: '抓握研究', url: 'https://pubmed.ncbi.nlm.nih.gov/20096580/' },
  })
  assert.equal(source, 2)
  assert.equal((await call('show_scene', args(7))).requested, true)
  const store = JSON.parse(await readFile(join(dir, 'library.json'), 'utf8'))
  assert.equal(store.request.sceneId, sceneId)
  assert.match(store.request.nonce, /^[a-f\d-]{36}$/i)
  const saved = await second.call('get_scene', { sceneId })
  assert.equal(saved.revision, 8)
  assert.equal(saved.scene.references[0].url, 'https://doi.org/' + paper.doi)
  assert.equal(saved.scene.references[0].locator, paper.locator)
  assert.equal(saved.scene.measure, '动作完成时间')
  assert.equal(saved.scene.notes.PMv.kind, 'reported')
  assert.equal(saved.scene.edges['aIPS>PMv'].source, 1)
  assert.deepEqual(saved.scene.layout, layout)
  assert.deepEqual(saved.scene.nodes, scene.nodes)
  await call('set_layout', { ...args(8), layout: {} })
  assert.deepEqual((await second.call('get_scene', { sceneId })).scene.layout, {})
})

test('strict inputs and optimistic revisions protect evidence from stale or inconsistent edits', async t => {
  const { call, reject, connect } = await fixture(t)
  const { library } = await call('create_library', { name: '研究' })
  const create = { libraryId: library.id, ...scene }
  await reject('create_scene', { ...create, nodes: ['Rubbish'] })
  await reject('create_scene', { ...create, nodes: ['M1', 'M1'] })
  await reject('create_scene', { ...create, tags: ['not-in-atlas'] })
  await reject('create_scene', { ...create, references: [{ citation: '无效链接', url: 'file:///etc/hosts' }] })
  await reject('create_scene', { ...create, references: [{ citation: '无效 DOI', doi: 'not-a-doi' }] })
  await reject('create_scene', { ...create, path: '/tmp/other' })
  const { sceneId, revision } = await call('create_scene', {
    ...create, notes: { M1: { text: '摘记', kind: 'reported', source: 1 } },
    edges: { 'aIPS>PMv': { text: '待检验' } },
  })
  const target = { sceneId, expectedRevision: revision }
  await reject('annotate_node', { ...target, node: 'M1', text: '无出处', kind: 'reported' })
  await reject('annotate_node', { ...target, node: 'M1', text: '越界', source: 2 })
  await reject('annotate_edge', { ...target, from: 'aIPS', to: 'M1', text: '跨节点' })
  await reject('annotate_edge', { ...target, from: 'M1', to: 'PMv', text: '反向' })
  await reject('update_scene', { ...target, changes: { nodes: ['V1'] } })
  await reject('update_scene', { ...target, changes: { references: [{ citation: '另一篇文献' }] } }, /REFERENCE_CHANGED/)
  await reject('set_layout', { ...target, layout: { M1: { x: 1.1, y: 0.2 } } })
  await reject('set_layout', { ...target, layout: { V1: { x: 1, y: 0.2 } } })
  await reject('show_scene', { sceneId: 'missing' })
  assert.equal((await call('list_libraries')).revision, 2)
  const other = await connect()
  await other.call('update_scene', { ...target, changes: { name: '第二位编辑者' } })
  await reject('update_scene', { ...target, changes: { name: '过时写入' } }, /CONFLICT/)
  const saved = await call('get_scene', { sceneId })
  assert.equal(saved.scene.name, '第二位编辑者')
  assert.equal(saved.scene.edges['aIPS>PMv'].kind, 'hypothesis')
  assert.equal(saved.revision, 3)
})
