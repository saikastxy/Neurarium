import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const dir='dist/AppIcon.iconset'
fs.mkdirSync(dir,{recursive:true})
execFileSync('swift',['-module-cache-path','/private/tmp/neuroscope-module-cache','scripts/icon.swift',dir])
function entry(name,data) {
  const head=Buffer.alloc(8)
  head.write(name)
  head.writeUInt32BE(8+data.length,4)
  return Buffer.concat([head,data])
}
const codes=['icp4','ic11','icp5','ic12','ic07','ic13','ic08','ic14','ic09','ic10']
const data=codes.map((code,i)=>{
  const n=[16,32,128,256,512][i>>1]
  return entry(code,fs.readFileSync(`${dir}/icon_${n}x${n}${i%2?'@2x':''}.png`))
})
fs.writeFileSync('assets/AppIcon.icns',entry('icns',Buffer.concat(data)))
