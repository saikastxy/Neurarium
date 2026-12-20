import { test, before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { constants as fs } from 'node:fs'
import { link, mkdir, mkdtemp, open, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { promisify } from 'node:util'
import { readStore, commitStore } from '../mcp/store.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const windows = process.platform === 'win32'
const empty = { version: 1, revision: 0, libraries: [], scenes: [], request: null }
const previous = process.env.NEUROSCOPE_DATA_DIR
const run = promisify(execFile)
let temp, dir, file, executable, index = 0

before(async () => {
  temp = await mkdtemp(join(tmpdir(), 'neuroscope-store-'))
  if (windows) return
  executable = join(temp, 'store-cli')
  await run('xcrun', ['clang', '-fobjc-arc', '-O2', '-Wall', '-Wextra', '-framework', 'Foundation',
    'native/LibraryStore.m', 'native/tests/store-cli.m', '-o', executable], { cwd: root })
})

beforeEach(() => {
  dir = join(temp, '隔离资料库 ' + ++index)
  process.env.NEUROSCOPE_DATA_DIR = dir
  file = join(dir, 'library.json')
})

after(async () => {
  if (previous == null) delete process.env.NEUROSCOPE_DATA_DIR
  else process.env.NEUROSCOPE_DATA_DIR = previous
  if (temp) await rm(temp, { recursive: true, force: true })
})

// Electron and MCP run the same storage module in separate processes. Keep
// testing the actual Objective-C reader/writer on macOS.
const windowsClient = `
  import { json } from 'node:stream/consumers'
  import { readStore, commitStore } from './mcp/store.mjs'
  const { action, data } = await json(process.stdin)
  console.log(JSON.stringify(action === 'read' ? await readStore() : await commitStore(data)))
`
async function native(body) {
  const job = run(windows ? process.execPath : executable, windows ? ['--input-type=module', '--eval', windowsClient] : [],
    { cwd: root, env: { ...process.env, NEUROSCOPE_DATA_DIR: dir }, maxBuffer: 20 << 20 })
  job.child.stdin.end(JSON.stringify(body))
  return JSON.parse((await job).stdout)
}
const nativeRead = () => native({ action: 'read' })
const nativeCommit = data => native({ action: 'commit', data })

test('the data directory cannot depend on the desktop or MCP working directory', async () => {
  for (const path of windows ? ['relative', 'C:relative', '\\relative', '/relative'] : ['relative']) {
    process.env.NEUROSCOPE_DATA_DIR = path
    await assert.rejects(readStore(), /绝对路径/)
    await assert.rejects(commitStore(empty), /绝对路径/)
  }
})

test('both readers leave a missing library untouched, then round-trip through both writers', async () => {
  assert.deepEqual(await Promise.all([readStore(), nativeRead()]), [empty, empty])
  await assert.rejects(stat(dir), { code: 'ENOENT' })
  const original = { ...empty, libraries: [{ name: '垂直知觉 / α', note: '字符串内的 ,} 与 ,] 均合法' }] }
  const first = await nativeCommit(original)
  assert.deepEqual(first, { ...original, revision: 1 })
  assert.deepEqual(await readStore(), first)
  const pending = { ...first, scenes: [{ id: 1, active: true }], request: { scene: 1 } }
  const second = await commitStore(pending)
  assert.deepEqual(second, { ...pending, revision: 2 })
  assert.equal(pending.revision, 1)
  assert.deepEqual(await nativeRead(), second)
  assert.deepEqual((await readdir(dir)).sort(), ['.library.lock', 'library.json'])
  if (!windows) {
    for (const location of [dir, file, join(dir, '.library.lock')]) {
      assert.equal((await stat(location)).mode & 0o777, location === dir ? 0o700 : 0o600)
    }
  }
  for (const commit of [nativeCommit, commitStore]) await assert.rejects(commit(first), /CONFLICT/)
  assert.deepEqual(await readStore(), second)
})

test('one kernel lock protects both writers, stale concurrent commits cannot replace the winner', async () => {
  await mkdir(dir, { mode: 0o700 })
  const lock = await open(join(dir, '.library.lock'), fs.O_RDWR | fs.O_CREAT | (windows ? 0x10000000 : 0x20), 0o600)
  const writes = Array.from({ length: 8 }, (_, id) =>
    (id % 2 ? nativeCommit : commitStore)({ ...empty, request: { id } }))
  const combined = Promise.allSettled(writes)
  try {
    await wait(120)
    await assert.rejects(stat(file), { code: 'ENOENT' })
  } finally {
    await lock.close()
  }
  const results = await combined
  const saved = results.filter(r => r.status === 'fulfilled')
  assert.equal(saved.length, 1)
  for (const r of results) if (r.status === 'rejected') assert.match(r.reason.message, /CONFLICT/)
  assert.deepEqual(await readStore(), saved[0].value)
  assert.deepEqual(await nativeRead(), saved[0].value)
})

test('both sides reject malformed, incompatible and oversized files without replacing them', async () => {
  await mkdir(dir, { mode: 0o700 })
  const malformed = [
    '', 'null', '{', JSON.stringify(empty).replace(/}$/, ',}'),
    JSON.stringify({ ...empty, version: true }), JSON.stringify({ ...empty, revision: -1 }),
    JSON.stringify({ ...empty, request: [] }), JSON.stringify({ ...empty, scenes: null }),
    JSON.stringify({ ...empty, libraries: 'oops' }), JSON.stringify({ ...empty, unknown: 1 }),
    Buffer.alloc((16 << 20) + 1),
  ]
  for (const content of malformed) {
    await writeFile(file, content, { mode: 0o600 })
    await Promise.all([readStore(), nativeRead(), commitStore(empty), nativeCommit(empty)]
      .map(p => assert.rejects(p, /格式无效|16 MB/)))
    assert.equal(Buffer.compare(await readFile(file), Buffer.from(content)), 0)
  }
})

test('both sides reject invalid submissions, overflow and oversized snapshots', async () => {
  const current = await commitStore(empty)
  for (const changes of [{ revision: true }, { revision: .25 }, { revision: Number.MAX_SAFE_INTEGER },
    { version: 2 }, { request: 1 }, { request: { text: 'a'.repeat(16 << 20) } }]) {
    const data = { ...current, ...changes }
    await Promise.all([commitStore(data), nativeCommit(data)].map(p => assert.rejects(p, /格式无效|16 MB/)))
  }
  assert.deepEqual(await readStore(), current)
})

test('neither side follows library file symlinks', async t => {
  await mkdir(dir, { mode: 0o700 })
  const other = join(temp, 'outside.json')
  await writeFile(other, JSON.stringify(empty), { mode: 0o600 })
  try {
    await symlink(other, file)
  } catch (error) {
    if (windows && error.code === 'EPERM') return t.skip('Windows requires symlink privileges')
    throw error
  }
  await Promise.all([readStore(), nativeRead(), commitStore(empty), nativeCommit(empty)].map(p => assert.rejects(p)))
  assert.equal(await readFile(other, 'utf8'), JSON.stringify(empty))
})

test('hard links and redirected data directories cannot replace another file', async () => {
  const other = join(temp, 'other')
  await mkdir(other, { mode: 0o700 })
  const original = join(other, 'library.json')
  await writeFile(original, JSON.stringify(empty), { mode: 0o600 })
  await symlink(other, dir, windows ? 'junction' : 'dir')
  await assert.rejects(readStore(), /资料库目录/)
  await assert.rejects(commitStore(empty), /资料库目录/)
  await rm(dir)
  await mkdir(dir, { mode: 0o700 })
  await link(original, file)
  await assert.rejects(readStore(), /独立文件/)
  await assert.rejects(commitStore(empty), /独立文件/)
  assert.equal(await readFile(original, 'utf8'), JSON.stringify(empty))
})

test('writers can reopen the lock after a process exits with it held', async () => {
  await mkdir(dir, { mode: 0o700 })
  await run(process.execPath, ['--eval', `
    const fs = require('node:fs')
    fs.openSync('.library.lock', fs.constants.O_RDWR | fs.constants.O_CREAT | ${windows ? 0x10000000 : 0x20}, 0o600)
    process.exit(0)
  `], { cwd: dir })
  assert.equal((await commitStore(empty)).revision, 1)
  assert.deepEqual(await nativeRead(), { ...empty, revision: 1 })
})

test('Windows defaults to the current user’s LocalAppData directory', { skip: !windows }, async () => {
  const env = { ...process.env, LOCALAPPDATA: dir }
  delete env.NEUROSCOPE_DATA_DIR
  const job = run(process.execPath, ['--input-type=module', '--eval', windowsClient], { cwd: root, env })
  job.child.stdin.end(JSON.stringify({ action: 'commit', data: empty }))
  await job
  const saved = await readFile(join(dir, 'Neurarium', 'library.json'), 'utf8')
  assert.deepEqual(JSON.parse(saved), { ...empty, revision: 1 })
})
