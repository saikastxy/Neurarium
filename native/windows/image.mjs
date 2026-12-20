import { win32 } from 'node:path'
import { crc32 } from 'node:zlib'
import { PNG } from 'pngjs'

const formats = [
  { name: 'PNG 图像', extensions: ['png'], mime: 'png' },
  { name: 'JPEG 图像', extensions: ['jpg', 'jpeg'], mime: 'jpeg' },
  { name: 'TIFF 图像', extensions: ['tiff', 'tif'], mime: 'png' },
]
const pngHeader = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
const invalid = () => { throw Error('导出图像格式无效。') }

function safeStem(stem) {
  const name = stem.slice(0, 128).toWellFormed().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .trim().replace(/[ .]+$/, '')
  if (!name || /^(con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i.test(name)) return 'Neurarium'
  return name
}

// Check Chromium's non-interlaced PNG before asking the decoder to allocate pixels.
function checkPNG(bytes) {
  if (bytes.length < 45 || !bytes.subarray(0, 16).equals(pngHeader)) invalid()
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20)
  if (!width || !height || width * height > 40_000_000 || bytes[24] !== 8 ||
      ![2, 6].includes(bytes[25]) || bytes[26] || bytes[27] || bytes[28]) invalid()
  let image = false
  for (let i = 8; i + 12 <= bytes.length;) {
    const end = i + 8 + bytes.readUInt32BE(i)
    if (end + 4 > bytes.length || crc32(bytes.subarray(i + 4, end)) !== bytes.readUInt32BE(end)) invalid()
    const type = bytes.toString('latin1', i + 4, i + 8)
    if (type === 'IHDR' && i !== 8) invalid()
    if (type === 'IDAT' && end > i + 8) image = true
    if (type === 'IEND') {
      if (!image || end !== i + 8 || end + 4 !== bytes.length) invalid()
      return
    }
    i = end + 4
  }
  invalid()
}

function checkJPEG(bytes) {
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8 ||
      bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) invalid()
  let frame = false
  for (let i = 2; i + 4 < bytes.length;) {
    const type = bytes.readUInt16BE(i), length = bytes.readUInt16BE(i + 2)
    if (type < 0xff00 || length < 2 || i + 2 + length >= bytes.length - 2) invalid()
    if (type === 0xffc0 || type === 0xffc2) {
      frame = length >= 11 && bytes.readUInt16BE(i + 5) && bytes.readUInt16BE(i + 7)
    }
    if (type === 0xffda && length >= 8 && frame) return
    i += 2 + length
  }
  invalid()
}

// Little-endian TIFF, one uncompressed strip. PNG provides straight RGBA,
// so ExtraSamples must be 2 (unassociated alpha), not premultiplied alpha.
function tiff({ width, height, data }) {
  const count = 14
  const bits = 8 + 2 + count * 12 + 4 // after the IFD and zero next-IFD offset
  const resolution = bits + 8, pixels = resolution + 8
  const out = Buffer.alloc(pixels + data.length)
  out.write('II')
  out.writeUInt16LE(42, 2)
  out.writeUInt32LE(8, 4)
  out.writeUInt16LE(count, 8)
  let offset = 10
  function field(tag, type, value, length = 1) {
    out.writeUInt16LE(tag, offset)
    out.writeUInt16LE(type, offset + 2)
    out.writeUInt32LE(length, offset + 4)
    out.writeUInt32LE(value, offset + 8)
    offset += 12
  }
  const SHORT = 3, LONG = 4, RATIONAL = 5
  field(256, LONG, width)
  field(257, LONG, height)
  field(258, SHORT, bits, 4)
  field(259, SHORT, 1) // no compression
  field(262, SHORT, 2) // RGB
  field(273, LONG, pixels)
  field(277, SHORT, 4) // samples per pixel
  field(278, LONG, height)
  field(279, LONG, data.length)
  field(282, RATIONAL, resolution)
  field(283, RATIONAL, resolution)
  field(284, SHORT, 1) // interleaved channels
  field(296, SHORT, 2) // inches
  field(338, SHORT, 2)
  for (let i = 0; i < 4; i++) out.writeUInt16LE(8, bits + i * 2)
  out.writeUInt32LE(96, resolution)
  out.writeUInt32LE(1, resolution + 4)
  out.set(data, pixels)
  return out
}

export function prepareImage({ filename, dataURL }) {
  if (typeof filename !== 'string' || typeof dataURL !== 'string' || dataURL.length > (128 << 20)) invalid()
  const parsed = win32.parse(filename)
  const ext = parsed.ext.slice(1).toLowerCase()
  const format = formats.find(f => f.extensions.includes(ext))
  if (!format) invalid()
  const prefix = 'data:image/' + format.mime + ';base64,'
  if (!dataURL.startsWith(prefix)) invalid()
  const encoded = dataURL.slice(prefix.length)
  let bytes = Buffer.from(encoded, 'base64')
  if (bytes.toString('base64') !== encoded) invalid()
  if (format.mime === 'jpeg') checkJPEG(bytes)
  else checkPNG(bytes)
  if (format.extensions[0] === 'tiff') bytes = tiff(PNG.sync.read(bytes))
  return { filename: safeStem(parsed.name) + '.' + ext, bytes, extensions: format.extensions, name: format.name }
}
