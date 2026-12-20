import { randomUUID } from 'node:crypto'
import { constants as fs } from 'node:fs'
import { lstat, mkdir, open, rename, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

// Keep this small on-disk contract in sync with native/LibraryStore.m.
const limit = 16 * 1024 * 1024
const tooLarge = '资料库超过 16 MB 上限。'
const invalid = '资料库格式无效或版本不受支持。'
const windows = process.platform === 'win32'
const unsafeFile = '资料库路径不是当前用户拥有的独立文件。'
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const fresh = () => ({ version: 1, revision: 0, libraries: [], scenes: [], request: null })

function validate(data) {
  if (!record(data) || Object.keys(data).length !== 5 || data.version !== 1 ||
      !Number.isSafeInteger(data.revision) || data.revision < 0 ||
      !Array.isArray(data.libraries) || !Array.isArray(data.scenes) ||
      !(data.request === null || record(data.request))) throw new Error(invalid)
  return data
}

function decode(bytes) {
  let data
  try {
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new Error(invalid)
  }
  return validate(data)
}

function defaultDirectory() {
  if (windows) return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Neurarium')
  return join(homedir(), 'Library', 'Application Support', 'NeuroScope')
}

async function directory(create) {
  const location = process.env.NEUROSCOPE_DATA_DIR ?? defaultDirectory()
  // A root-relative Windows path depends on the caller's current drive.
  if (!isAbsolute(location) || (windows && /^[\\/](?![\\/])/.test(location))) {
    throw new Error('资料库目录必须是绝对路径。')
  }
  const dir = resolve(location)
  if (create) await mkdir(dir, { recursive: true, mode: 0o700 })
  let info
  try {
    info = await lstat(dir)
  } catch (error) {
    if (!create && error.code === 'ENOENT') return null
    throw error
  }
  // On Windows the per-user directory inherits the LocalAppData ACL. There
  // are no POSIX ownership or group/world permission bits to check there.
  if (!info.isDirectory() || (!windows && (info.uid !== process.geteuid() || (info.mode & 0o022)))) {
    throw new Error('资料库目录必须由当前用户独占写入，且不能是符号链接。')
  }
  return dir
}

async function openStoreFile(path, flags) {
  // Windows lacks O_NOFOLLOW. Reject links, then match the file ID to the
  // open handle before reading. A concurrent rename may require another try.
  for (let attempt = 0; attempt < 3; attempt++) {
    let before
    let mode = flags | fs.O_NOFOLLOW | fs.O_NONBLOCK
    if (windows) {
      try {
        before = await lstat(path, { bigint: true })
        if (!before.isFile()) throw new Error(unsafeFile)
        mode = flags & ~fs.O_CREAT
      } catch (error) {
        if (error.code !== 'ENOENT' || !(flags & fs.O_CREAT)) throw error
        mode = flags | fs.O_EXCL
      }
    }
    const file = await open(path, mode, 0o600)
    try {
      const info = await file.stat({ bigint: true })
      if (!info.isFile() || info.nlink > 1n || (!windows && info.uid !== BigInt(process.geteuid()))) {
        throw new Error(unsafeFile)
      }
      if (!before || (before.dev === info.dev && before.ino === info.ino)) return { file, size: Number(info.size) }
    } catch (error) {
      await file.close()
      throw error
    }
    await file.close()
  }
  throw new Error('读取时资料库发生变化，请重试。')
}

// An open descriptor continues to refer to a complete snapshot across a rename.
async function readSnapshot(dir) {
  let snapshot
  try {
    snapshot = await openStoreFile(join(dir, 'library.json'), fs.O_RDONLY)
  } catch (error) {
    if (error.code === 'ENOENT') return fresh()
    throw error
  }
  const { file, size } = snapshot
  try {
    if (size > limit) throw new Error(tooLarge)
    const bytes = await file.readFile()
    if (bytes.length !== size) throw new Error('读取时资料库发生变化，请重试。')
    return decode(bytes)
  } finally {
    await file.close()
  }
}

export async function readStore() {
  const dir = await directory(false)
  return dir ? readSnapshot(dir) : fresh()
}

async function writerLock(dir) {
  // Node omits these names. libuv's UV_FS_O_EXLOCK (uv/win.h) sets
  // CreateFileW share mode to zero. Darwin's O_EXLOCK is in <sys/fcntl.h>.
  // Both release the kernel lock on close, including a process crash.
  if (!windows && process.platform !== 'darwin') throw new Error('共享资料库需要 Windows 或 macOS 文件锁。')
  const O_EXLOCK = windows ? 0x10000000 : 0x20
  const flags = fs.O_RDWR | fs.O_CREAT | O_EXLOCK
  const deadline = performance.now() + 5000
  while (true) {
    try {
      const { file } = await openStoreFile(join(dir, '.library.lock'), flags)
      return file
    } catch (error) {
      // EEXIST is a race to create the very first Windows lock file.
      if (windows ? !['EBUSY', 'EEXIST'].includes(error.code) : error.code !== 'EAGAIN') throw error
      if (performance.now() >= deadline) throw new Error('资料库正在写入，请稍后重试。')
      await wait(20)
    }
  }
}

async function replaceSnapshot(dir, bytes) {
  const temp = join(dir, '.library.' + randomUUID() + '.tmp')
  const file = await open(temp, 'wx', 0o600)
  try {
    try {
      await file.writeFile(bytes)
      await file.sync()
    } finally {
      await file.close()
    }
    // A reader or virus scanner can briefly prevent MoveFileExW from
    // replacing the old file. Keep the writer lock and never unlink the old data.
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(temp, join(dir, 'library.json'))
        break
      } catch (error) {
        if (!windows || attempt >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error
        await wait(25)
      }
    }
  } catch (error) {
    await unlink(temp).catch(() => {})
    throw error
  }
}

export async function commitStore(data) {
  // Snapshot the payload before the first await. Don't mutate the caller's revision.
  validate(data)
  if (data.revision === Number.MAX_SAFE_INTEGER) throw new Error(invalid)
  const bytes = Buffer.from(JSON.stringify({ ...data, revision: data.revision + 1 }))
  if (bytes.length > limit) throw new Error(tooLarge)
  const next = decode(bytes)
  const dir = await directory(true)
  const lock = await writerLock(dir)
  try {
    const current = await readSnapshot(dir)
    if (current.revision !== next.revision - 1) throw new Error('CONFLICT 资料库已更新，请刷新后重试。')
    await replaceSnapshot(dir, bytes)
    return next
  } finally {
    await lock.close()
  }
}
