import { build } from 'esbuild'
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve, extname, sep } from 'node:path'

const serve = process.argv.includes('--serve')
const base = 'assets/atlas/'
const out = 'web/'
mkdirSync(out+'licenses',{recursive:true})

function packAtlas() {
  const index = JSON.parse(readFileSync(base+'index.json','utf8'))
  const content = {}
  for(const p of index.parts) {
    for(const key of ['file','ao','labels']) if(p[key]) {
      content[p[key]]=readFileSync(base+p[key]).toString('base64')
    }
  }
  writeFileSync(out+'atlas.js','window.atlasIndex='+JSON.stringify(index)+';window.atlasData='+JSON.stringify(content)+';')
  for(const file of readdirSync(base)) if(/\.(txt|md)$/i.test(file)) copyFileSync(base+file,out+'licenses/'+file)
  copyFileSync('node_modules/three/LICENSE',out+'licenses/Three.txt')
}

async function compile() {
  copyFileSync('src/index.html',out+'index.html')
  copyFileSync('src/style.css',out+'style.css')
  await build({entryPoints:['src/main.js'],outfile:out+'app.js', minify: !serve, target:'safari16',format:'iife',bundle:true,legalComments:'eof'})
}
if(existsSync(base+'index.json')) packAtlas()
else if(!serve) throw new Error('Missing assets/atlas/index.json')
await compile()

if (serve) {
  const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.css':'text/css'}
  createServer(async (req,res)=>{
    try {
      let url=req.url.split('?')[0]
      if(url==='/') {await compile();url='/index.html'}
      if(url==='/atlas.js' && !existsSync(out+'atlas.js')) packAtlas()
      const path=resolve(out,'.'+url)
      if(!path.startsWith(resolve(out)+sep)) throw Error()
      res.writeHead(200,{'Content-Type':mime[extname(path)]||'text/plain;charset=utf-8','Cache-Control':'no-store'})
      res.end(readFileSync(path))
    } catch(e) { if(!res.headersSent)res.writeHead(404);res.end(String(e)) }
  }).listen(5173,'127.0.0.1',()=>console.log('http://127.0.0.1:5173'))
}
