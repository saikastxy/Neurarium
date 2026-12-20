import {layers,pathways,regions} from './knowledge.js'
export const tags=layers.flatMap((l,layer)=>l.groups.flatMap((g,group)=>g.tags.map(t=>({...t,layer,group,parent:g.name}))))
export const tagById=Object.fromEntries(tags.map(t=>[t.id,t]))
export const regionIds=selection=>[...new Set([...selection].flatMap(id=>tagById[id].regions))]
export function recommend(selection,custom=[]){
  return [...custom,...pathways].map(p=>{
    const matched=p.tags.filter(id=>selection.has(id))
    const complete=matched.length===p.tags.length
    return {p,matched,complete}
  }).filter(x=>x.matched.length).sort((a,b)=>b.matched.length-a.matched.length||Number(b.complete)-Number(a.complete))
}

const normalize=s=>s.toLowerCase().normalize('NFKC').replace(/[^\p{Letter}\p{Number}]+/gu,' ')
function score(text,title,q){
  const normalized=normalize(text),name=normalize(title)
  if(name===q)return 100
  if(name.includes(q))return 75
  if(normalized.includes(q))return 50
  const pairs=q.match(/(?=[\u4e00-\u9fff]{2})[\u4e00-\u9fff]/g)
  if(!pairs&&q.indexOf(' ')<0)return 0
  const parts=q.split(/\s+/)
  if(parts.length>1&&parts.every(w=>normalized.includes(w)))return 45
  let overlap=0
  for(let i=1;i<q.length;i++){
    const pair=q.slice(i-1,i+1)
    if(/^[\u4e00-\u9fff]{2}$/.test(pair)&&normalized.includes(pair))overlap++
  }
  return overlap>=Math.max(1,(q.length-1)*.18)?Math.min(35,overlap*7):0
}
export function find(query,custom=[]){
  const q=normalize(query.trim()).trim()
  const result={paths:[],tags:[],regions:[]}
  if(!q)return result
  const rank=(items,build)=>items.map(item=>({item,value:score(...build(item),q)})).filter(x=>x.value).sort((a,b)=>b.value-a.value).map(x=>x.item)
  result.regions=rank(Object.keys(regions),id=>[id+' '+regions[id].name+' '+regions[id].en,regions[id].name])
  result.tags=rank(tags,t=>[[t.name,t.parent,layers[t.layer].name,...t.keywords,...t.regions,...t.regions.map(id=>regions[id].name),t.description].join(' '),t.name])
  result.paths=rank([...custom,...pathways],p=>[[p.name,p.question,p.description,...p.keywords,...p.tags.map(id=>tagById[id].name),...p.nodes,
    ...p.nodes.map(id=>regions[id].name),...(p.references||[]).flatMap(r=>[r.citation,r.url,r.note,r.locator]),
    ...Object.values(p.notes||{}).map(n=>n.text),...Object.values(p.edges||{}).map(n=>n.text)].join(' '),p.name])
  return result
}

