// The app and the MCP process accept precisely the same on-disk records.
// Reject corrupt data instead of normalising it to an empty library.
import { regions } from './knowledge.js'
import { tagById } from './search.js'

export function emptyStore(){
  return {version:1,revision:0,libraries:[],scenes:[],request:null}
}
function check(ok,message){
  if(!ok) throw new Error(message)
}
function record(item,label){
  check(item&&typeof item==='object'&&!Array.isArray(item),label+'格式有误')
  return item
}
function text(value='',label='内容',required=false,max=4000){
  check(typeof value==='string'&&!value.includes('\0'),label+'须为文本')
  const s=value.trim()
  check(!required||s,'请填写'+label)
  check(s.length<=max,label+'不能超过 '+max+' 字')
  return s
}
function identifier(value,kind){
  check(typeof value==='string'&&value.startsWith(kind+'-')&&/^[a-zA-Z0-9_-]{5,96}$/.test(value),'无效的 '+kind+' 标识')
  return value
}
function array(value,label,max=Infinity){
  check(Array.isArray(value),label+'须为列表')
  check(value.length<=max,label+'最多 '+max+' 项')
  return value
}
function distinct(values,label){
  check(new Set(values).size===values.length,label+'重复，请检查')
  return values
}
export function normalizeLink(value=''){
  let url=text(value,'文献链接')
  if(!url)return ''
  if(/^doi:\s*/i.test(url))url=url.replace(/^doi:\s*/i,'')
  if(/^10\.\d{4,9}\/\S+$/i.test(url))url='https://doi.org/'+url
  let parsed
  try{parsed=new URL(url)}catch{}
  check(parsed&&['https:','http:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password,'请输入有效的 DOI 或 http(s) 文献链接')
  return parsed.href
}
export function makeLibrary(raw){
  const {id='lib-'+crypto.randomUUID(),name,description}=record(raw,'情境库')
  return {id:identifier(id,'lib'),name:text(name,'库名称',true,80),description:text(description,'库简介')}
}
function reference(value){
  const {citation,url,locator,note}=record(value,'文献')
  return {citation:text(citation,'文献题名或引文',true),url:normalizeLink(url),locator:text(locator,'页码或图号'),note:text(note,'文献摘记')}
}
export function edgesOf(nodes){
  return nodes.slice(1).map((id,i)=>nodes[i]+'>'+id)
}
function annotations(items={},allowed,count){
  const out={}
  for(const [key,entry] of Object.entries(record(items,'标注'))){
    check(allowed.includes(key),'标注指向通路以外的节点或连线 '+key)
    const {kind='hypothesis',source=0,text:note}=record(entry,'标注')
    check(['reported','inferred','hypothesis'].includes(kind),'请选择有效的证据类型')
    check(Number.isInteger(source)&&source>=0&&source<=count,'标注引用了不存在的文献')
    check(kind!=='reported'||source>0,'原文报告需要关联文献，请为 '+key.replace('>',' → ')+' 指定出处')
    out[key]={text:text(note,'标注内容',true),kind,source}
  }
  return out
}
export function layoutFor(value={},nodes=Object.keys(regions)){
  const out={}
  for(const [id,p] of Object.entries(record(value,'标注位置'))){
    check(nodes.includes(id),'标注位置对应的脑区不在本情境中')
    check([p?.x,p?.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1),'标注位置须在 0 到 1 之间')
    out[id]={x:p.x,y:p.y}
  }
  return out
}
export function makeScene(raw){
  const {id='scene-'+crypto.randomUUID(),libraryId,name,description,question,measure,limitation,
    keywords=[],nodes,tags=[],steps=[],references=[],notes,edges,layout}=record(raw,'情境')
  check(array(nodes,'脑区',12).length,'至少选择一个脑区')
  distinct(nodes,'脑区')
  check(nodes.every(id=>typeof id==='string'&&Object.hasOwn(regions,id)),'包含图谱中不存在的脑区')
  distinct(array(tags,'功能标签',90),'功能标签')
  check(tags.every(id=>typeof id==='string'&&Object.hasOwn(tagById,id)),'包含不存在的功能标签')
  array(steps,'层级说明',4)
  const refs=array(references,'文献',32).map(reference)
  return {
    id:identifier(id,'scene'),libraryId:identifier(libraryId,'lib'),name:text(name,'情境名称',true,80),
    description:text(description,'情境说明'),question:text(question,'研究问题'),measure:text(measure,'观察指标'),
    limitation:text(limitation,'研究局限'),keywords:array(keywords,'关键词',128).map(k=>text(k,'关键词',true,120)),
    nodes:[...nodes],tags:[...tags],steps:Array.from({length:4},(_,i)=>text(steps[i],'层级说明')),
    references:refs,notes:annotations(notes,nodes,refs.length),edges:annotations(edges,edgesOf(nodes),refs.length),
    layout:layoutFor(layout,nodes)
  }
}
export function validateStore(raw){
  const {version,revision,libraries,scenes,request}=record(raw,'情境库文件')
  check(version===1&&Number.isSafeInteger(revision)&&revision>=0,'情境库版本不兼容，已停止写入')
  const libs=array(libraries,'情境库').map(l=>{identifier(l?.id,'lib');return makeLibrary(l)})
  const ids=new Set(distinct(libs.map(l=>l.id),'库标识'))
  const data=array(scenes,'情境').map(s=>{
    identifier(s?.id,'scene')
    check(ids.has(s.libraryId),'情境所属的库不存在')
    return makeScene(s)
  })
  const sceneIds=new Set(distinct(data.map(s=>s.id),'情境标识'))
  if(request!==null){
    check(sceneIds.has(request?.sceneId),'展示请求对应的情境不存在')
    text(request.nonce,'展示请求编号',true,128)
  }
  return {version,revision,libraries:libs,scenes:data,request:request?{sceneId:request.sceneId,nonce:request.nonce}:null}
}

export function escapeHtml(s){
  return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
}

