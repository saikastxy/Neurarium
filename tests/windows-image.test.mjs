import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crc32 } from 'node:zlib'
import { PNG } from 'pngjs'
import { prepareImage } from '../native/windows/image.mjs'

const pixels = Buffer.from([240, 0, 18, 255, 12, 150, 91, 80, 0, 0, 0, 0, 10, 20, 30, 1])
const png = PNG.sync.write({ data: pixels, width: 2, height: 2 })
const url = data => 'data:image/png;base64,' + data.toString('base64')
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP7//2Q=='
const image = (filename, dataURL = url(png)) => prepareImage({ filename, dataURL })

test('Windows image dialog suggests a valid base name and preserves PNG and JPEG bytes', () => {
  const result = image('C:\\tmp\\..\\视图*请核对?|<>:".PNG')
  assert.equal(result.filename, '视图-请核对------.png')
  assert.deepEqual(result.extensions, ['png'])
  assert.deepEqual(result.bytes, png)
  assert.equal(image('../CoM1.test.png').filename, 'Neurarium.png')
  assert.equal(image('aux.png').filename, 'Neurarium.png')
  const jpg = image('视觉引导抓取.jpg', jpeg)
  assert.deepEqual(jpg.extensions, ['jpg', 'jpeg'])
  assert.equal(jpg.filename, '视觉引导抓取.jpg')
  assert.deepEqual(jpg.bytes, Buffer.from(jpeg.split(',')[1], 'base64'))
})

test('Windows TIFF export retains straight alpha and top-to-bottom RGBA samples', () => {
  const { bytes, extensions } = image('透明.tiff')
  assert.deepEqual(extensions, ['tiff', 'tif'])
  assert.equal(bytes.subarray(0, 4).toString('hex'), '49492a00')
  const offset = bytes.readUInt32LE(4)
  const count = bytes.readUInt16LE(offset)
  const fields = new Map()
  for (let i = 0; i < count; i++) {
    const entry = offset + 2 + 12 * i
    fields.set(bytes.readUInt16LE(entry), bytes.readUInt32LE(entry + 8))
  }
  assert.equal(bytes.readUInt32LE(offset + 2 + count * 12), 0)
  assert.equal(fields.get(256), 2)
  assert.equal(fields.get(257), 2)
  assert.equal(fields.get(277), 4)
  assert.equal(fields.get(338), 2)
  assert.equal(fields.get(279), pixels.length)
  assert.deepEqual(bytes.subarray(fields.get(273)), pixels)
})

test('Windows export rejects unsupported, mislabeled, corrupt and oversized images', () => {
  const corrupt = Buffer.from(png)
  corrupt[corrupt.length - 1] ^= 1
  const large = Buffer.from(png)
  large.writeUInt32BE(0xffffffff, 16)
  large.writeUInt32BE(crc32(large.subarray(12, 29)), 29)
  for (const [file, data] of [
    ['test.exe'], ['test.png.exe'], ['test.jpg'], ['test.tiff', jpeg], ['test.png', jpeg],
    ['test.png', url(png) + ' '], ['test.png', url(corrupt)], ['test.tif', url(large)],
    ['test.jpeg', jpeg.slice(0, -4)], ['test.jpg', 'data:image/jpeg;base64,/9j/2Q=='],
    ['test.png', url(png.subarray(0, -12))], ['test.png', 'data:,'],
  ]) assert.throws(() => image(file, data), /图像格式无效/)
})
