import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
mkdirSync('test-results',{recursive:true})
const b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const p=await b.newPage({viewport:{width:1440,height:900}})
p.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text())})
p.on('pageerror',e=>console.log(e.message))
await p.goto(pathToFileURL(process.cwd()+'/web/index.html').href)
await p.waitForTimeout(1500)
for(const [width,height] of [[1440,900],[1024,690]]){
  await p.setViewportSize({width,height})
  await p.waitForTimeout(450)
  await p.screenshot({path:'test-results/main'+width+'.png'})
}
await b.close()

