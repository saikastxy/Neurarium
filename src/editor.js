import { layers, regions, sources } from './knowledge'
import { tags } from './search'
import { makeLibrary,makeScene,edgesOf,escapeHtml as esc } from './library'
import { icon } from './icons'

export const kinds={hypothesis:'待验证假设',inferred:'综合推断',reported:'原文报告'}
const number=i=>String(i+1).padStart(2,'0')
const option=(id,title,current)=>`<option value="${esc(id)}" ${id===current?'selected':''}>${esc(title)}</option>`
const field=(label,key,value,placeholder='',lines=0,max=4000)=>{
  const props=`data-field="${key}" maxlength="${max}" placeholder="${esc(placeholder)}"`
  return `<label class="field"><span>${label}</span>${lines?`<textarea ${props} rows="${lines}">${esc(value)}</textarea>`:`<input type="text" ${props} value="${esc(value)}">`}</label>`
}
const button=(cmd,html,id='',cls='border',title='')=>`<button class="${cls}" data-cmd="${cmd}" data-key="${esc(id)}" ${title?'aria-label="'+esc(title)+'" title="'+esc(title)+'"':''}>${html}</button>`
const reference=()=>({citation:'',url:'',locator:'',note:''})
const noteDefault=()=>({kind:'hypothesis',text:'',source:0})
const keep=(obj,keys,filter=()=>true)=>Object.fromEntries(Object.entries(obj).filter(([id,v])=>keys.includes(id)&&filter(v)))

export function copyScene(p){
  if(p.libraryId){
    const {id,...copy}=structuredClone(p)
    return {...copy,name:(p.name+' 副本').slice(0,80)}
  }
  const {name,nodes,tags,description,keywords,question,measure,limitation}=p
  return {name,nodes:[...nodes],tags:[...tags],description,keywords:[...keywords],question,measure,limitation,
    steps:p.steps.map(s=>s.description),references:p.refs.map(k=>({...reference(),citation:sources[k].citation,url:sources[k].url}))}
}

export function editor({root,draft,libraries,save,cancel,selection,initialTab=0}){
  const isLib=!draft.nodes
  let tab=initialTab,active=draft.nodes?.[0],dirty=false,search='',busy=false,copy=false
  const tabs=['情境资料','脑区与通路','文献与摘记','四层标签']
  const panel=root.querySelector('.modal-body')
  root.querySelector('.modal-head button:last-child').removeAttribute('data-act')
  root.querySelector('.modal-head button:last-child').dataset.cmd='cancel'
  root.querySelector('.modal-head button[aria-label="返回"]')?.remove()
  const foot=root.querySelector('.modal-foot')
  function footer(){
    foot.innerHTML=`<span class="form-msg" role="status"></span>${button('cancel','取消')}${button('save',icon('check',16)+(isLib?'保存情境库':copy?'另存为新情境':'保存并查看'),'','primary')}`
  }
  function error(message){
    foot.querySelector('.form-msg').textContent=message
  }
  function leave(){
    if(busy)return
    if(!dirty){cancel();return}
    foot.innerHTML=`<span class="form-msg">还有未保存的修改。</span>${button('stay','继续编辑')}${button('discard','放弃修改','','danger border')}`
  }
  function libFields(){
    return field('库名称 *','name',draft.name,'例如 空间感知与导视设计',0,80)+field('库简介','description',draft.description,'研究主题、文献范围或收录标准',4)
  }
  function about(){
    return `<div class="form-pair title-pair">
      ${field('情境名称 *','name',draft.name,'用一段日常事件命名',0,80)}
      ${libraries.length?`<label class="field"><span>所属情境库</span><select data-field="libraryId">${libraries.map(l=>option(l.id,l.name,draft.libraryId)).join('')}</select></label>`:field('新建情境库 *','libraryName',draft.libraryName,'我的情境库',0,80)}
      </div>${field('情境与机制','description',draft.description,'记录实验情境、任务和主要发现。可在「脑区与通路」中逐个标记证据。',3)}
      ${field('研究问题','question',draft.question,'希望用这个情境解释什么？')}
      <div class="form-pair">${field('可观察指标','measure',draft.measure,'例如 反应时、正确率')+field('关键词','keywordText',draft.keywordText,'使用空格或逗号分隔')}</div>
      ${field('研究局限','limitation',draft.limitation,'写下证据适用的条件和仍待检验的关系',2)}
      <div class="summary-edit">${button('tab',icon('nodes')+(draft.nodes.length?draft.nodes.join(' → '):'选择脑区与通路'),1,'pill')}${button('tab',icon('book')+(draft.references.length?draft.references.length+' 篇文献':'添加文献'),2,'pill')}</div>`
  }
  function refs(){
    return `<div class="editor-head"><p>每篇文献可供多个脑区或连线引用。文献仅保存在本机。</p>${button('addRef',icon('plus',15)+'新增文献')}</div>
      ${draft.references.map((ref,i)=>`<section class="citation-card">
        <div class="editor-head"><strong>文献 ${number(i)}</strong>${button('delRef',icon('clear',16)+'移除',i,'compact')}</div>
        ${field('题名或完整引文 *','references.'+i+'.citation',ref.citation,'作者、年份、题名、期刊')}
        <div class="form-pair">${field('DOI 或网页链接','references.'+i+'.url',ref.url,'10.… 或 https://…')+field('页码、图号或章节','references.'+i+'.locator',ref.locator,'例如 第 8 页，图 3b')}</div>
        ${field('证据摘记','references.'+i+'.note',ref.note,'研究方法、对照条件、原文报告的结果',2)}
      </section>`).join('')||'<div class="editor-blank">点击「新增文献」粘贴论文引文、DOI 和摘记。</div>'}`
  }
  function functions(){
    return `<p>只选研究确实涉及的标签。四层说明均可留空，标签可用于检索和推荐。</p>${layers.map((l,i)=>`<section class="type-section">
      <h3>${l.name}层</h3>
      <div class="editor-tags">${tags.filter(t=>t.layer===i).map(t=>`<button data-cmd="tag" data-key="${t.id}" aria-pressed="${draft.tags.includes(t.id)}" title="${esc(t.parent+' · '+t.description)}">${esc(t.name)}</button>`).join('')}</div>
      ${field(l.name+'过程说明','steps.'+i,draft.steps[i],'这一步发生了什么？')}
    </section>`).join('')}`
  }
  function atlasList(){
    const q=search.toLowerCase().trim()
    return Object.entries(regions).filter(([k,r])=>[k,r.name,r.en].join(' ').toLowerCase().includes(q)).map(([k,r])=>
      `<button data-cmd="add" data-key="${k}" title="${esc(r.en)}" ${draft.nodes.includes(k)?'disabled':''}><b>${k}</b>${r.name}${icon(draft.nodes.includes(k)?'check':'plus',14)}</button>`
    ).join('')||'<p>未找到对应脑区。</p>'
  }
  function flow(){
    const list=draft.nodes
    return list.map((id,i)=>{
      const edge=list[i-1]+'>'+id
      return (i?button('pick',icon('arrow',17),edge,'edge '+(active===edge?'selected ':'')+(draft.edges[edge]?.text?'noted':''),'标注连线 '+edge.replace('>',' → ')):'')+
        button('pick',id,id,'node-key '+(active===id?'selected ':'')+(draft.notes[id]?.text?'noted':''),regions[id].name)
    }).join('')
  }
  function annotation(){
    if(!active)return '<div class="editor-blank">按顺序添加脑区。点击脑区或箭头，分别记录证据。</div>'
    const link=active.includes('>'),key=(link?'edges':'notes')+'.'+active
    const i=draft.nodes.indexOf(active)
    const item=(link?draft.edges:draft.notes)[active]||noteDefault()
    const name=link?active.split('>').map(id=>regions[id].name).join(' → '):active+' · '+regions[active].name
    return `<div class="editor-head"><strong>${esc(name)}</strong><div class="row">
      ${link?'':(i?button('earlier',icon('left',15),'','tiny','前移脑区'):'')+(i+1<draft.nodes.length?button('later',icon('right',15),'','tiny','后移脑区'):'')+button('remove',icon('clear',15),'','tiny','移除脑区')}
    </div></div>
    ${field(link?'连线证据':'脑区标注',key+'.text',item.text,link?'说明两个脑区之间的关系和证据，避免把相关性写成因果。':'说明本文献中该脑区参与的任务、条件或效应。',3)}
    <div class="form-pair"><label class="field"><span>证据类型</span><select data-field="${esc(key)}.kind">${Object.entries(kinds).map(([k,name])=>option(k,name,item.kind)).join('')}</select></label>
    <label class="field"><span>对应文献</span><select data-field="${esc(key)}.source">${option(0,'未指定',item.source)+draft.references.map((r,j)=>option(j+1,number(j)+' · '+(r.citation||'待填写'),item.source)).join('')}</select></label></div>
    <div class="editor-head"><small>原文报告需指明出处。</small>${button('tab','管理文献'+icon('ne',13),2,'compact')}</div>`
  }
  function pathway(){
    const removed=Object.keys(draft.edges).filter(k=>draft.edges[k].text&&!edgesOf(draft.nodes).includes(k))
    return `<div class="path-builder"><div class="region-picker">
      <div class="library-search">${icon('search',16)}<input type="search" aria-label="查找脑区" id="atlas-search" placeholder="搜索名称或缩写" value="${esc(search)}"></div>
      <div id="atlas-list">${atlasList()}</div></div>
      <section class="path-right">
        <div class="editor-head"><strong>有序通路 <small>${draft.nodes.length} / 12</small></strong>${button('selection','从当前视图带入','','compact')}</div>
        <div class="editable-flow">${flow()||'<small>从左侧列表添加脑区</small>'}</div>
        <small>点击节点或箭头添加标注。单个脑区也可以保存。</small>
        ${removed.length?`<p class="caution">保存后将移除已断开的连线标注　${esc(removed.map(k=>k.replace('>',' → ')).join('、'))}</p>`:''}
        <section class="annotation-card">${annotation()}</section>
      </section>
    </div>`
  }
  function paint(reset=true){
    const y=reset?0:panel.scrollTop
    const scroll=root.querySelector('#atlas-list')?.scrollTop||0
    panel.innerHTML=isLib?libFields():`<div class="edit-tabs">${tabs.map((label,i)=>button('tab',`<b>${number(i)}</b>${label}`,i,tab===i?'selected':'')).join('')}</div>
       <div class="edit-form">${[about,pathway,refs,functions][tab]()}</div>`
    panel.scrollTop=y
    if(root.querySelector('#atlas-list'))root.querySelector('#atlas-list').scrollTop=scroll
  }
  function move(delta){
    const i=draft.nodes.indexOf(active)
    const dest=i+delta
    if(i>=0&&dest>=0&&dest<draft.nodes.length){
      draft.nodes.splice(i,1)
      draft.nodes.splice(dest,0,active)
    }
  }
  async function submit(){
    if(busy)return
    busy=true
    const saveBtn=foot.querySelector('[data-cmd=save]')
    saveBtn.disabled=true
    try{
      if(!draft.name.trim()){tab=0;paint();throw Error('请填写名称')}
      if(isLib)return await save(makeLibrary(draft))
      if(!draft.nodes.length){tab=1;paint();throw Error('至少选择一个脑区')}
      const lib=libraries.length?null:makeLibrary({name:draft.libraryName})
      const valid=v=>!!v.text.trim()
      const refs=draft.references
      if(refs.some(r=>!r.citation.trim())){tab=2;paint();throw Error('请补充文献题名，或移除空白文献')}
      const model=makeScene({...draft,id:copy?undefined:draft.id,libraryId:lib?.id||draft.libraryId,
        keywords:draft.keywordText.split(/[\s,，、;；]+/).filter(Boolean),references:refs,
        notes:keep(draft.notes,draft.nodes,valid),edges:keep(draft.edges,edgesOf(draft.nodes),valid),layout:keep(draft.layout,draft.nodes)})
      await save(model,lib)
    }catch(e){
      if(e.message.includes('已被修改')&&!isLib){copy=true;saveBtn.textContent='另存为新情境'}
      error(e.message||String(e))
    }finally{busy=false;saveBtn.disabled=false}
  }
  function change(e){
    const el=e.target
    if(el.id==='atlas-search'){search=el.value;root.querySelector('#atlas-list').innerHTML=atlasList();return}
    if(!el.dataset.field)return
    const keys=el.dataset.field.split('.')
    let dest=draft
    for(const k of keys.slice(0,-1))dest=dest[k]??=noteDefault()
    const prop=keys.at(-1)
    dest[prop]=prop==='source'?+el.value:el.value
    dirty=true
    if(prop==='text')root.querySelector('.editable-flow .selected')?.classList.toggle('noted',!!el.value.trim())
  }
  function handle(e){
    const el=e.target.closest('[data-cmd]')
    if(!el||busy)return
    const {cmd,key}=el.dataset
    switch(cmd){
      case 'cancel':leave();return
      case 'discard':cancel();return
      case 'stay':footer();return
      case 'save':submit();return
      case 'tab':tab=+key;paint();return
      case 'pick':active=key;paint(false);return
      case 'tag':{
        const on=draft.tags.includes(key)
        draft.tags=on?draft.tags.filter(id=>id!==key):[...draft.tags,key]
        el.setAttribute('aria-pressed',!on);dirty=true;return
      }
      case 'add':
        if(draft.nodes.length>=12){error('每条通路最多 12 个脑区');return}
        if(!draft.nodes.includes(key))draft.nodes.push(key)
        active=key;break
      case 'selection':{
        const view=selection()
        if(!view.nodes.length){error('当前视图没有可用脑区');return}
        draft.nodes=view.nodes;draft.tags=view.tags;draft.layout=view.layout
        active=draft.nodes[0];break
      }
      case 'earlier':move(-1);break
      case 'later':move(1);break
      case 'remove':{
        const i=draft.nodes.indexOf(active)
        if(i>=0)draft.nodes.splice(i,1)
        active=draft.nodes[i]||draft.nodes.at(-1);break
      }
      case 'addRef':
        if(draft.references.length>=32){error('每个情境最多关联 32 篇文献');return}
        draft.references.push(reference());dirty=true;paint(false)
        root.querySelectorAll('.citation-card input').item((draft.references.length-1)*3)?.focus()
        return
      case 'delRef':
        draft.references.splice(+key,1)
        for(const note of [...Object.values(draft.notes),...Object.values(draft.edges)]){
          if(note.source===+key+1)note.source=0
          else if(note.source>+key+1)note.source--
        }
        break
      default:return
    }
    dirty=true;footer();paint(false)
  }
  root.oninput=change
  root.onclick=handle
  footer();paint()
  return {leave}
}

