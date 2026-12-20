import {icon} from './icons'
import {pathways,regions,layers} from './knowledge'
import {find,tagById} from './search'
import {escapeHtml as esc,edgesOf} from './library'
import {editor,copyScene,kinds} from './editor'
import {repository,isShared} from './repository'
import {windows} from './desktop'

const $=q=>document.querySelector(q)
const btn=(act,id,label,cls='border')=>`<button class="${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`
// Foundation dictionaries may come back in a different key order from Node.
const equal=(a,b)=>a===b||!!(a&&b&&typeof a==='object'&&typeof b==='object'&&
  Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k])))
const renderText=(title,value)=>value?`<h3>${title}</h3><p class="prose">${esc(value)}</p>`:''
const hint=(message)=>`<div class="editor-blank">${esc(message)}</div>`
const libraryOption=(id,label,count)=>`<option value="${id}">${esc(label)} · ${count}</option>`

export function noteView(scene,id,includeCitation=false){
  const note=scene?.notes?.[id]||scene?.edges?.[id]
  if(!note)return ''
  const ref=scene.references[note.source-1]
  return `<div class="observed">
    <strong>${esc(id.replace('>',' → '))}</strong><span class="kind ${note.kind}">${kinds[note.kind]}</span>
    ${ref?' <small>['+note.source+'] '+esc(ref.locator)+'</small>':''}
    <p class="prose">${esc(note.text)}</p>
    ${ref&&includeCitation?cite(ref,note.source):''}
  </div>`
}
function cite(ref,i){
  const title=`[${i}] ${esc(ref.citation)}`
  return `<section class="ref-item">
    ${ref.url?`<a href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer">${title} ${icon('ne',13)}</a>`:title}
    ${ref.locator?`<small>${esc(ref.locator)}</small>`:''}${ref.note?`<p class="prose">${esc(ref.note)}</p>`:''}
  </section>`
}
function cards(list){
  return `<div class="scenario-grid">${list.map(p=>btn('pathInfo',p.id,
    `<div><b>${esc(p.name)}</b>${icon('ne',16)}</div>
     <span>${esc((p.question||p.description||p.nodes.map(n=>regions[n].name).join(' → ')).slice(0,128))}</span>
     <small>${p.libraryId?'自建 · '+p.nodes.length+' 个脑区 · '+p.references.length+' 篇文献':p.tags.map(id=>tagById[id].name).join(' / ')}</small>`,'scenario')).join('')}</div>`
}

export function createResearch({show,back,close,apply,selection,toast,onData}){
  let filter='all',query='',lastRequest='',editing=null,opened=null
  try{lastRequest=localStorage.getItem('neuroscope.shown')||''}catch{}
  const store=repository({error:toast,change(data,old,origin){
    onData(data,old,origin)
    if($('#scenarios'))updateList()
    if(origin==='external')consumeRequest()
  }})
  const scene=id=>store.data.scenes.find(p=>p.id===id)
  const library=id=>store.data.libraries.find(l=>l.id===id)
  const allScenes=()=>[...store.data.scenes].reverse()
  function consumeRequest(){
    const r=store.data.request
    if(!r||lastRequest===r.nonce||$('#dialog').open||!scene(r.sceneId))return
    lastRequest=r.nonce
    try{localStorage.setItem('neuroscope.shown',lastRequest)}catch{}
    const p=scene(r.sceneId)
    apply(p)
    toast('已载入 Agent 请求的情境「'+p.name+'」')
  }
  function updateList(){
    const tab=$('#library-filter')
    if(!tab)return
    const {libraries,scenes}=store.data
    if(!['all','built'].includes(filter)&&!library(filter))filter='all'
    tab.innerHTML=libraryOption('all','全部情境',scenes.length+pathways.length)+libraryOption('built','内置示例',pathways.length)+
      libraries.map(l=>libraryOption(l.id,l.name,scenes.filter(p=>p.libraryId===l.id).length)).join('')
    tab.value=filter
    const lib=library(filter)
    $('#lib-info').innerHTML=lib?`<div>${esc(lib.description||lib.name)}</div>${btn('editLibrary',lib.id,'管理情境库','compact')}`:
      `<div>从日常事件出发，记录脑区、通路和文献依据。</div>${btn('mcpInfo','',icon('nodes',15)+' Agent · MCP','compact')}`
    const list=query?find(query,allScenes()).paths:[...allScenes(),...pathways]
    const visible=list.filter(p=>filter==='all'||(filter==='built'?!p.libraryId:filter===p.libraryId))
    $('#scenarios').innerHTML=visible.length?cards(visible):query?hint('没有匹配的情境，请更换关键词。'):
      `<div class="editor-blank">这个库还没有情境。可以记录一篇论文，也可以从内置示例复制。<div class="row">${btn('newScene','','新建情境','primary')}${btn('useCurrent','','从当前视图带入')}</div></div>`
  }
  function browser(){
    return {title:'情境库',wide:true,body:`<div class="library-controls">
      <select id="library-filter" aria-label="选择情境库"></select>
      <div class="library-search">${icon('search')}<input id="scenario-query" type="search" placeholder="搜索情境、脑区或文献" aria-label="搜索情境" value="${esc(query)}"></div>
      ${btn('newLibrary','',icon('plus',15)+'新建库')}${btn('newScene','',icon('plus',16)+'新建情境','primary')}</div>
      <div id="lib-info" class="editor-head"></div><div id="scenarios"></div>`,
      bind(){
        $('#library-filter').onchange=e=>{filter=e.target.value;updateList()}
        $('#scenario-query').oninput=e=>{query=e.target.value.trim();updateList()}
        updateList();store.refresh()
      }}
  }
  function detail(p){
    const refs=p.references.map((r,i)=>cite(r,i+1)).join('')
    const steps=p.steps.map((s,i)=>s?renderText(layers[i].name+'层',s):'').join('')
    const notes=p.nodes.map((id,i)=>noteView(p,id)+noteView(p,edgesOf(p.nodes)[i])).join('')
    return {title:esc(p.name),body:`<div class="eyebrow">${icon('book',16)} ${esc(library(p.libraryId).name)} · 自建情境</div>
      <p class="prose">${esc(p.description)}</p>
      <div class="flow">${p.nodes.map(k=>btn('region',k,k,'flow-id')).join(icon('arrow',15))}</div>
      <div class="wrap">${p.tags.map(id=>btn('tagInfo',id,tagById[id].name,'pill')).join('')}</div>
      ${notes?'<h3>脑区与连线证据</h3>'+notes:''}
      ${steps}${renderText('研究问题',p.question)}${renderText('观察指标',p.measure)}${renderText('研究局限',p.limitation)}
      <div class="note">按录入顺序展示功能关系。请核对原文及实验条件，箭头本身不证明因果或直接解剖连接。</div>
      ${refs?'<h3>文献与摘记</h3>'+refs:'<p>尚未录入参考文献。</p>'}`,
      foot:btn('deleteScene',p.id,'删除','danger compact')+btn('duplicateScene',p.id,'复制')+btn('editScene',p.id,'编辑情境')+btn('applyPath',p.id,icon('view',16)+'载入情境','primary')}
  }
  function composer(type,id){
    const lib=type==='newLibrary'||type==='editLibrary'
    const original=type==='editScene'?scene(id):type==='editLibrary'?library(id):null
    const copy=type==='duplicateScene'?(scene(id)||pathways.find(p=>p.id===id)):null
    const {libraries}=store.data
    let draft=lib?{name:'',description:''}:{
      libraryId:library(filter)?.id||libraries[0]?.id,libraryName:'我的情境库',name:'',description:'',question:'',measure:'',limitation:'',
      tags:[],nodes:[],steps:['','','',''],keywords:[],references:[],notes:{},edges:{},layout:{}}
    if(original)Object.assign(draft,structuredClone(original))
    if(copy)Object.assign(draft,copyScene(copy))
    if(type==='useCurrent')Object.assign(draft,selection())
    if(!lib)draft.keywordText=draft.keywords.join(' ')
    async function save(value,newLibrary){
      await store.mutate(data=>{
        const group=lib?data.libraries:data.scenes
        const i=group.findIndex(x=>x.id===value.id)
        if(original&&value.id===original.id){
          if(i<0||!equal(group[i],original))throw Error('此条目已被修改或移除，请返回核对或另存副本。')
          group[i]=value
        }else{
          if(i>=0)throw Error('标识重复，请重新创建')
          group.push(value)
        }
        if(newLibrary)data.libraries.push(newLibrary)
        if(!lib&&!data.libraries.some(l=>l.id===value.libraryId))throw Error('所属情境库已被移除，请返回后重新选择。')
      })
      editing=null;query='';filter=lib?value.id:value.libraryId
      if(lib)show('library',null,'root')
      else {apply(scene(value.id));close()}
      toast(lib?'情境库已保存':'已保存并载入「'+value.name+'」')
    }
    return {title:lib?(original?'管理情境库':'新建情境库'):original?'编辑情境':copy?'复制到我的情境库':'新建情境',wide:!lib,
      body:'',foot:' ',editor:true,
      bind(){
        editing=editor({root:$('#dialog-body'),draft,libraries,selection,save,cancel:back,initialTab:type==='useCurrent'?1:0})
        if(lib&&original){
          const count=store.data.scenes.filter(p=>p.libraryId===id).length
          $('.modal-body').insertAdjacentHTML('beforeend',count?`<p>此库有 ${count} 个情境。移走或删除全部情境后可删除空库。</p>`:btn('deleteLibrary',id,'删除空库','danger compact'))
        }
      }}
  }
  function deletion(type,id){
    const isLib=type==='deleteLibrary',item=isLib?library(id):scene(id)
    return {title:isLib?'删除空库':'删除情境',body:`<p>确认删除「${esc(item.name)}」？${isLib?'':'对应的文献摘记、通路和标注也会删除。'}此操作不可撤销。</p><p id="delete-error" role="alert"></p>`,
      foot:btn('prev','','取消')+'<button class="danger border" id="confirm-remove">确认删除</button>',
      bind(){
        $('#confirm-remove').onclick=async()=>{
          try{
            await store.mutate(data=>{
              const group=isLib?data.libraries:data.scenes
              const i=group.findIndex(p=>p.id===id)
              if(i<0||!equal(group[i],item))throw Error('条目发生变化，请重新打开后核对。')
              if(isLib&&data.scenes.some(p=>p.libraryId===id))throw Error('只允许删除空库。')
              if(!isLib&&data.request?.sceneId===id)data.request=null
              group.splice(i,1)
            })
            show('library',null,'root')
          }catch(e){$('#delete-error').textContent=e.message}
        }
      }}
  }
  function agentInfo(){
    const path=windows?.mcpPath??(isShared()?decodeURIComponent(new URL('../mcp/server.cjs',location.href).pathname):null)
    return {title:'连接 Agent · MCP',body:`<p class="intro">${isShared()?'此应用与本机 MCP 服务共用情境库。':'浏览器预览仅使用本地网页存储，请在 Windows 或 Mac 桌面应用中与 Agent 协作。'}</p>
    <h3>让 Agent 按文献建立情境</h3><p>在支持本地 MCP 的客户端中提供论文或摘录，要求 Agent 核对出处，检索脑区，写入自建情境库。它可以标注节点、相邻连线和标签布局，并请求本应用显示结果。</p>
    <div class="note">示例请求　请阅读我提供的论文，为“空间判断”建一个库。记录实验中报告的脑区、文献页码或图号，把推断的连接单独标记，最后在 Neurarium 展示。</div>
    <h3>本地服务配置</h3>
    ${path?`<p>选择标准输入输出（stdio），以本机 Node.js ${windows?24:22} 或更新版本运行下列脚本。使用桌面界面无需另装 Node.js。</p>
    <pre class="config-text">${esc(JSON.stringify({mcpServers:{neurarium:{command:'node',args:[path]}}},null,2))}</pre>`:
      '<p>在桌面应用的「情境库」中打开「Agent · MCP」，可复制包含本机脚本路径的配置。</p>'}
    <p>仅向可信客户端启用。连接后 Agent 可以读取和更新自建库。服务不自动读取文件或上传论文，客户端如何处理文献取决于该客户端。</p>`}
  }
  function panel(type,id){
    editing=null
    opened=type
    if(type==='library')return browser()
    if(type==='mcpInfo')return agentInfo()
    if(type==='pathInfo'&&scene(id))return detail(scene(id))
    if(type==='deleteLibrary'||type==='deleteScene')return deletion(type,id)
    if(['newLibrary','editLibrary','newScene','editScene','duplicateScene','useCurrent'].includes(type))return composer(type,id)
  }
  function reset(){
    editing=null;opened=null;query=''
    consumeRequest()
  }
  async function layout(id,previous,next){
    try{
      await store.mutate(data=>{
        const p=data.scenes.find(s=>s.id===id)
        if(!p)throw Error('情境已被移除')
        if(!equal(p.layout,previous))throw Error('布局已在其他窗口更新，请核对后再拖动。')
        p.layout=next
      })
    }catch(e){toast('布局未写入。'+e.message)}
  }
  return {start:store.start,scene,allScenes,panel,reset,layout,leave(){if(!editing)return false;editing.leave();return true},
    current:()=>opened}
}

