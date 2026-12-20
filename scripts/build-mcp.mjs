import {build} from 'esbuild'
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'

const out=resolve(process.argv[2]||'dist/mcp')
mkdirSync(out,{recursive:true})
const result=await build({entryPoints:['mcp/server.mjs'],outfile:out+'/server.cjs',format:'cjs',platform:'node',target:'node22',bundle:true,minify:true,metafile:true,legalComments:'eof'})
const licenses=new Map()
for(const file of Object.keys(result.metafile.inputs)){
  if(!file.startsWith('node_modules/'))continue
  const dir=file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1]||dirname(file)
  if(licenses.has(dir))continue
  const license=readdirSync(dir).find(s=>/^licen[sc]e(\..+)?$/i.test(s))
  const pkg=JSON.parse(readFileSync(dir+'/package.json','utf8'))
  licenses.set(dir,`${pkg.name} ${pkg.version} / ${pkg.license}\n${license?readFileSync(dir+'/'+license,'utf8'):''}`)
}
writeFileSync(out+'/THIRD_PARTY.txt',[...licenses.values()].join('\n\n'))

