import { Brain, views, styles } from './brain'
import { layers, regions, pathways, sources, mappingNote } from './knowledge'
import { tags, tagById, regionIds, recommend, find } from './search'
import { icon } from './icons'
import { bearing } from './orientation'
import { createColors } from './colors'
import { createResearch, noteView } from './research'
import { escapeHtml as esc,layoutFor } from './library'
import { handlers, windows, altKeyName, exportShortcut } from './desktop'

const $=q=>document.querySelector(q)
const $$=q=>[...document.querySelectorAll(q)]
const saveImage=handlers?.saveImage
document.body.classList.toggle('mac',!!saveImage&&!windows)
$$('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
const layerIcons=['eye','cognition','decision','action']
const pad=n=>String(n).padStart(2,'0')
const surface=$('#canvas')
const dialog=$('#dialog')
const input=$('#search')
const chosen=new Set(),groups=[0,0,0,0]
let current=0,route=null,solo=null,preview=null,brain,toastTimer,panelStack=[],colors,research
const idsInLayer=i=>[...chosen].filter(id=>tagById[id].layer===i)
const matched=()=>recommend(chosen,research.allScenes())
const getPath=id=>research.scene(id)||pathways.find(p=>p.id===id)
const resolved=()=>solo?[solo]:route?.libraryId?[...new Set([...route.nodes,...regionIds([...chosen].filter(id=>!route.tags.includes(id)))])]:[...new Set([...(route?.nodes||[]),...regionIds(chosen)])]
const button=(act,id,name,cls='',extra='')=>`<button class="${cls}" data-act="${act}" data-id="${id}" ${extra}>${name}</button>`
const code=id=>`<b class="code">${id}</b>`
const regionButton=id=>button('region',id,code(id)+regions[id].name,'region-btn')
const flow=p=>p.nodes.map(id=>button('region',id,id,'flow-id')).join(icon('arrow',15))
function toast(message){
  clearTimeout(toastTimer)
  $('#toast').textContent=message
  $('#toast').classList.add('show')
  toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2800)
}

function renderLayers(){
  const scroll=$('.layer-body')?.scrollTop||0
  $('#layers').innerHTML=layers.map((l,i)=>{
    const open=i===current,list=idsInLayer(i)
    const group=l.groups[groups[i]]
    const head=`<button class="layer-title" data-act="layer" data-id="${i}" aria-expanded="${open}">
      <span class="layer-icon">${icon(layerIcons[i],21)}</span>
      <strong>${l.name}层</strong><span class="latin">${l.en.toUpperCase()}</span>
      <span class="count ${list.length?'filled':''}">${pad(list.length)}</span>${icon('down',16)}
      </button>`
    if(!open)return `<section class="layer">${head}</section>`
    const filters=l.groups.map((g,n)=>{
      const checked=g.tags.some(t=>chosen.has(t.id))
      return button('group',n,g.name,'filter '+(groups[i]===n?'selected ':'')+(checked?'used':''),`aria-pressed="${groups[i]===n}"`)
    }).join('')
    const choices=group.tags.map(t=>{
      const checked=chosen.has(t.id)
      return `<div class="tag-row ${checked?'checked':''}">
        ${button('tag',t.id,`<span class="box">${checked?icon('check',12):''}</span>${t.name}`,'tag',`aria-pressed="${checked}" title="${t.description}"`)}
        ${button('tagInfo',t.id,icon('info',15),'tag-info',`title="查看${t.name}的解释和文献" aria-label="${t.name}详情"`)}
      </div>`
    }).join('')
    return `<section class="layer open">${head}
    <div class="layer-body">
      <div class="filters layer-${i}">${filters}</div>
      <div class="subhead"><span>${group.name}细分</span><i></i><small>可多选</small></div>
      <div class="choices">${choices}</div>
    </div></section>`
  }).join('')
  if($('.layer-body'))$('.layer-body').scrollTop=scroll
  $('#selection').innerHTML=`<button data-act="selection" class="selection">${icon('layers',19)}<span>已选标签 <b>${pad(chosen.size)}</b></span><i></i><span>关联脑区 <b>${pad(resolved().length)}</b></span>${icon('right',17)}</button>`
  $('[data-act="clear"]').disabled=!chosen.size&&!solo
}
function renderSearch(){
  const query=input.value.trim()
  $('#query').classList.toggle('searching',!!query)
  $('#layers').hidden=!!query;$('#results').hidden=!query
  if(!query)return
  const results=find(query,research.allScenes())
  const part=(name,list)=>list.length?`<h4>${name}<small>${list.length}</small></h4>${list.join('')}`:''
  $('#results').innerHTML=part('情境',results.paths.map(p=>button('pathInfo',p.id,icon('nodes')+esc(p.name)+icon('right',14),'result')))+
    part('脑区',results.regions.map(id=>button('region',id,code(id)+regions[id].name+icon('right',14),'result')))+
    part('功能标签',results.tags.map(t=>button('tagInfo',t.id,`<span>${t.name} <small>${layers[t.layer].name} / ${t.parent}</small></span>${icon(chosen.has(t.id)?'check':'right',15)}`,'result')))||
    `<p class="empty">没有找到相关条目。试试“拿杯子”“声音”或“深度”。</p>`
  $('#results').scrollTop=0
}
function renderRoute(){
  const el=$('#recommendation')
  if(solo){
    const r=regions[solo]
    el.innerHTML=`<div class="simple"><div><div class="eyebrow">${code(solo)} 脑区定位</div><h2>${r.name}</h2><p>${r.description}</p></div><div class="row">${button('region',solo,'脑区详情'+icon('ne',15),'border')}${button('backToTags','','返回标签视图','primary')}</div></div>`
    return
  }
  if(!route){
    const rec=matched()[0]
    const title=rec?esc(rec.p.name):chosen.size?'暂无匹配的典型通路':'从日常情境开始'
    const text=rec?`根据“${rec.matched.map(id=>tagById[id].name).join('、')}”推荐，查看完整情境可了解其余步骤。`:
      chosen.size?'当前视图标出了所选功能可能涉及的脑区，可以继续组合其他层级的标签。':'从情境库选择一个研究问题，或在右侧选择感知、认知、决策和行为标签。'
    el.innerHTML=`<div class="simple"><div><div class="eyebrow">${icon('nodes')} ${rec?'相关情境':'通路推荐'}</div><h2>${title}</h2><p>${text}</p></div>${rec?button('pathInfo',rec.p.id,'查看通路'+icon('arrow'),'primary'):button('library','',icon('library')+'情境库','border')}</div>`
    return
  }
  const p=route
  const nodes=p.nodes.map((id,i)=>{
    const pair=p.nodes[i-1]+'>'+id
    const arrow=p.edges?.[pair]?button('edgeNote',esc(pair),'<i></i>','connector quoted',
      `aria-label="查看 ${p.nodes[i-1]} 到 ${id} 的连线证据" title="查看连线证据"`):'<i class="connector"></i>'
    return (i?arrow:'')+button('region',id,`<span>${id}</span><small>${regions[id].name}</small>`,'node',`data-node="${i}"`)
  }).join('')
  const matches=p.tags.filter(id=>chosen.has(id)).length
  el.innerHTML=`<div class="route-top">
    <span class="eyebrow">${icon('nodes',19)}${p.libraryId?'自建情境':'推荐通路'}</span><span class="sep"></span>
    ${button('library','',esc(p.name)+icon('down',16),'route-name')}
    ${matches===p.tags.length&&chosen.size===p.tags.length?'':`<span class="matched">匹配 ${matches}/${p.tags.length}</span>`}
    ${p.libraryId?button('editScene',p.id,'编辑','edit-current'):''}
    ${button('pathInfo',p.id,'机制与文献'+icon('ne',15),'mechanism')}</div>
    <div class="route-row">
    ${button('play','',icon('play',19),'play','title="播放通路" aria-label="播放通路"')}
    <div class="chain">${nodes}</div></div>`
}
function currentView(){
  const {view,style,settings}=brain
  $('#label-menu-trigger').setAttribute('aria-label','脑区标注 · '+labelNames[settings.labelLanguage])
  const heading=bearing(brain.az,brain.elv,settings.language)
  if($('#orientation').dataset.bearing!==heading){
    $('#orientation').dataset.bearing=heading
    $('#orientation').innerHTML='<small>'+(settings.language==='en'?'View direction':'观察方位')+'</small><strong>'+heading+'</strong>'
    $('#orientation').title='以被观察者自身的左右为准。点击底部方位刻度可切换视角。'
  }
  $('#ring').classList.toggle('active',settings.compass)
  $('#ring').setAttribute('aria-pressed',settings.compass)
  if($('#view').dataset.value!==view){
    $('#view').innerHTML=icon('view',17)+(views[view]?.[0]||'自由视图')+icon('down',14)
    $('#view').dataset.value=view
  }
  if($('#style').dataset.value!==String(style)){
    $('#style').innerHTML=icon('shade',17)+styles[style]+icon('down',14)
    $('#style').dataset.value=style
  }
  $('#focus').innerHTML=icon(document.body.classList.contains('focused')?'shrink':'focus',18)
  $('#labels').classList.toggle('active',settings.labels)
  $('#labels').setAttribute('aria-pressed',settings.labels)
  $('#slice').hidden=style!==3
}
function sliceUI(){
  const {axis,cut}=brain.settings
  const range=[[-69,70],[-103,71],[-68,80]][axis]
  $('#slice').innerHTML=`<label>切片</label>${['矢状','冠状','水平'].map((v,i)=>button('axis',i,v,i===axis?'on':'')).join('')}<input type="range" id="cut" aria-label="切片位置" min="${range[0]}" max="${range[1]}" value="${cut}"><output>${cut} mm</output>`
  $('#cut').oninput=e=>{brain.settings.cut=+e.target.value;$('#slice output').textContent=e.target.value+' mm';brain.invalidate()}
}
function hideMenus(){
  $$('.popup').forEach(m=>m.classList.remove('visible'))
  $$('.menu-holder>button').forEach(b=>b.setAttribute('aria-expanded','false'))
}
function menu(id){
  const el=$('#'+id+'-menu'),was=el.classList.contains('visible')
  hideMenus()
  if(was)return
  el.classList.add('visible')
  el.previousElementSibling.setAttribute('aria-expanded','true')
  const option=(act,key,text,on)=>button(act,key,text+(on?icon('check',16):''),on?'on':'')
  if(id==='view')el.innerHTML=Object.keys(views).map(v=>option('setView',v,views[v][0],v===brain.view)).join('')
  if(id==='style')el.innerHTML=styles.map((s,i)=>option('setStyle',i,s,i===brain.style)).join('')
  if(id==='label'){
    el.innerHTML='<small>脑区标注语言</small>'+Object.entries(labelNames).map(([value,title])=>option('setLanguage',value,title,brain.settings.labelLanguage===value)).join('')+button('resetLayout','',icon('reset',14)+'恢复自动布局','reset-layout')+`<p>拖动标注调整位置，按住 ${altKeyName} 点击单个标注可复位。</p>`
  }
  if(id==='options'){
    const opts=brain.settings
    el.innerHTML=[['labels','脑区标注'],['auto','自动透视遮挡'],['grid','空间参考线'],['compass','显示方位环'],['exportCompass','导出时包含方位环']].map(([k,name])=>`<label>${name}<input type="checkbox" data-opt="${k}" ${opts[k]?'checked':''}></label>`).join('')+
      `<label>方位环语言${languageSelect("language",opts.language)}</label><label id="opacity">皮层不透明度 <output>${Math.round(opts.opacity*100)}%</output></label><input type="range" aria-label="皮层不透明度" min="10" max="100" value="${Math.round(opts.opacity*100)}">`
    el.oninput=e=>{
      if(e.target.type==='range'){
        opts.opacity=e.target.value/100
        $('#opacity output').textContent=e.target.value+'%'
      }else if(e.target.id==="language")opts.language=e.target.value
      else opts[e.target.dataset.opt]=e.target.checked
      persistDirection()
      brain.invalidate()
    }
  }
}
function showPlay(i){
  const el=$('.play')
  if(!el)return
  el.innerHTML=icon(i<0?'play':'pause',19)
  el.title=el.ariaLabel=i<0?'播放通路':'停止播放'
  $$('.node').forEach((b,n)=>b.classList.toggle('playing',n===i))
}
function tooltip(info,x,y){
  const el=$('#tooltip')
  el.hidden=!info
  if(!info)return
  const note=route?.notes?.[info.id]?.text
  el.textContent=info.edge?info.name+'\n'+info.text.slice(0,120):info.view?info.name:info.id?[info.id+' · '+info.name,note?.slice(0,120),info.hint].filter(Boolean).join('\n'):info.side+'侧 · '+info.name
  el.style.left=Math.max(8,Math.min(surface.clientWidth-el.offsetWidth-10,x+15))+'px'
  el.style.top=(y>surface.clientHeight-60?y-42:y+18)+'px'
}
function resetSearch(){
  input.value=''
  input.blur()
  renderSearch()
}
function refresh(){
  renderLayers()
  renderRoute()
  brain.notes=solo?{}:route?.notes||{}
  brain.edgeNotes=solo?{}:route?.edges||{}
  brain.labelPositions=positionsForView()
  colors.render(resolved(),!solo&&route?route.nodes:[],solo)
  colors.refreshPanel()
}
function applyPath(p){
  chosen.clear()
  p.tags.forEach(id=>{
    chosen.add(id)
    const t=tagById[id]
    groups[t.layer]=t.group
  })
  current=p.tags.length?tagById[p.tags[0]].layer:0;route=p;solo=null
  resetSearch()
  refresh()
  $('.layer-body')?.scrollTo(0,0)
}
function toggle(id){
  if(!tagById[id])return
  if(chosen.has(id))chosen.delete(id)
  else chosen.add(id)
  solo=null
  const rec=matched()[0]
  route=rec&&(rec.complete||rec.matched.length>=2&&rec.matched.length/chosen.size>=.6)?rec.p:null
  refresh()
}


function references(refs){
  return `<h3>相关研究</h3><div class="refs">${[...new Set(refs)].map(key=>{
    const s=sources[key]
    return `<a href="${s.url}" target="_blank" rel="noopener"><div>${s.title}<small>${s.citation}</small></div>${icon('ne',15)}</a>`
  }).join('')}</div>`
}
const tagShortcut=t=>button('tagInfo',t.id,t.name+(chosen.has(t.id)?icon('check',14):''),'pill')
function showPanel(type,id,push=true){
  if(push==='root')panelStack=[]
  if(push)panelStack.push([type,id])
  const panel=$('#dialog-body')
  panel.onclick=null;panel.oninput=null
  let title='',body='',foot='',wide=false
  const custom=research.panel(type,id)
  if(custom){({title,body,foot,wide=false}=custom)
  }else if(type==='pathInfo'){
    const p=pathways.find(p=>p.id===id)
    if(!p){dialog.close();toast('此情境已被移除');return}
    title=p.name
    const missing=p.tags.filter(id=>!chosen.has(id))
    body=`<div class="flow">${flow(p)}</div><p class="intro">${p.description}</p>
      ${missing.length?`<div class="note">此情境还包括“${missing.map(id=>tagById[id].name).join('、')}”。载入后将替换当前选择。</div>`:''}
      <h3>可能的加工过程</h3>
      <div class="steps">${p.steps.map((s,i)=>`<div><b>${pad(i+1)}</b><div><strong>${layers[i].name} · ${s.title}</strong><p>${s.description}</p></div></div>`).join('')}</div>
      <h3>研究问题</h3><p>${p.question}</p><p><strong>可观察指标</strong>　${p.measure}</p>
      <div class="note">${p.limitation} 通路连线只示意功能关联顺序，未重建神经纤维。</div>${references(p.refs)}`
    foot=button('duplicateScene',p.id,'复制到我的库','border')+(route===p&&!missing.length&&chosen.size===4&&!solo?button('playScene',id,icon('play',15)+'播放通路','primary'):button('applyPath',id,'载入四层标签'+icon('arrow',16),'primary'))
  }else if(type==='edgeNote'){
    title='连线证据'
    body=noteView(route,id,true)+'<div class="note">箭头表示情境中记录的顺序。请对照文献核实连接性质和方向。</div>'
    foot=button('pathInfo',route.id,'查看完整情境'+icon('arrow',15),'primary')
  }else if(type==='tagInfo'){
    const t=tagById[id]
    title=t.name
    const scenes=[...research.allScenes(),...pathways].filter(p=>p.tags.includes(id))
    body=`<span class="eyebrow">${layers[t.layer].name}层　/　${t.parent}</span><p class="intro">${t.description}</p>
      <h3>关联脑区</h3><div class="wrap">${t.regions.map(regionButton).join('')}</div>
      ${scenes.length?' <h3>相关情境</h3><div class="wrap">'+scenes.map(p=>button('pathInfo',p.id,esc(p.name)+icon('ne',14),'pill')).join('')+'</div>':''}${references(t.refs)}`
    foot=button('applyTag',id,chosen.has(id)?'移除标签':icon('plus')+'添加到选择','primary')
  }else if(type==='region'){
    const r=regions[id]
    title=r.name
    body=`<div class="region-title">${code(id)} ${r.en}</div>
      <p class="intro">${r.description}</p>
      ${noteView(route,id,true)}
      <div class="note">${r.bilateral&&r.xyz[0]?'双侧示意，文字标注随视角切换到较近的一侧。':r.xyz[0]===0?'靠近中线，标记为单一示意点。':'此处选取'+(r.xyz[0]>0?'右':'左')+'侧作为示例。'}高亮范围仅辅助定位。</div>
      ${layers.map((l,i)=>{
        const items=tags.filter(t=>t.layer===i&&t.regions.includes(id))
        return items.length?`<h3>${l.name}层</h3><div class="wrap">${items.map(tagShortcut).join('')}</div>`:''
      }).join('')}
      ${references(r.refs)}`
    foot=button('locate',id,icon('frame')+'单独定位','primary')
  }else if(type==='anatomy'){
    const {name,side,point,part}=id
    title=side+'侧 · '+name
    const nearest=Object.keys(regions).map(key=>{
      const r=regions[key],xyz=[...r.xyz]
      if(r.bilateral)xyz[0]=Math.sign(point[0])*Math.abs(xyz[0])
      const dist=Math.hypot(...xyz.map((v,i)=>v-point[i]))
      return {key,dist}
    }).filter(v=>v.dist<30).sort((a,b)=>a.dist-b.dist).slice(0,4)
    body=`<div class="eyebrow">${['lh','rh'].includes(part)?'Desikan–Killiany 皮层分区':'Mindboggle 模板结构'}</div><p>点击处的模板坐标约为 [${point.map(x=>Math.round(x)).join(', ')}] mm（近似 MNI152，右、前、上为正方向）。</p>
      <h3>邻近的功能标记</h3>
      <div class="wrap">${nearest.map(v=>regionButton(v.key)).join('')||'此处附近没有收录功能标记。'}</div>
      <p class="note">邻近列表只按点击位置与示意点之间的直线距离筛选。解剖分区和功能区域并不一一对应。</p>`
  }else if(type==='selection'){
    title='当前选择'
    const rec=matched()
    body=layers.map((l,i)=>{
      const ids=idsInLayer(i)
      return ids.length?`<h3>${l.name}层</h3><div class="wrap">${ids.map(id=>`<span class="pair">${button('tagInfo',id,tagById[id].name)}${button('remove',id,icon('close',14),'','aria-label="移除'+tagById[id].name+'"')}</span>`).join('')}</div>`:''
    }).join('')+
      (resolved().length?`<h3>当前视图脑区</h3><div class="wrap">${resolved().map(regionButton).join('')}</div>`:'<p>尚未选择功能标签。</p>')+
      (rec.length?`<h3>相关情境</h3>${rec.map(({p,matched})=>button('pathInfo',p.id,`${esc(p.name)} <small>匹配 ${matched.length}/${p.tags.length} 个情境标签</small>${icon('right',16)}`,'result')).join('')}`:'')
    foot=button('useCurrent','',icon('plus',16)+'将当前视图存为情境','primary')
  }else if(type==='help'){
    title='使用指南与数据来源'
    body=`<p class="intro">用 Neurarium 把日常现象拆成可以检索和讨论的研究问题。当前版本收录 ${tags.length} 个标签、${Object.keys(regions).length} 个功能区域和 ${pathways.length} 个情境。</p>
    <h3>怎样开始</h3><p>在情境库中选择“界面目标搜索”，或在右侧搜索“按钮”。点击分类可展开细分标签，勾选后叠加高亮。点击标签旁的 ⓘ 可查看解释和研究依据。下方“已选标签”可逐一移除选择。</p>
    <p>当至少两个标签与同一情境吻合，且能覆盖六成以上的所选标签，或匹配该情境的全部四项时，自动显示示例通路。其余情况只推荐相关情境，或保留脑区视图。推荐取决于标签重合数，不能视作实验概率。切换情境会替换已有标签。</p>
    <h3>怎样看图</h3><p>拖动旋转，按住 Shift 拖动平移，滚轮或双指缩放。悬停查看解剖分区，点击表面或文字标注了解详情。双侧标记只向当前视角较近的一侧引线。通路优先显示，其他选中区域保留较浅高亮。标签较多时请从“关联脑区”查阅全部。</p>
    <p>在「情境库」中可以建立多个库、添加情境，或复制内置情境后再编辑。按论文记录脑区顺序，点击节点和箭头标注证据。自建情境可只标注一个脑区，也可省略论文未涉及的层级。查看 Agent 使用说明请打开情境库中的「Agent · MCP」。</p>
    <p>左上角「标注」可切换中文、英文、中英双语和缩写。拖动文字调整排版，按住 ${altKeyName} 点击可复位单个标注。导出默认保留当前位置和语言。</p>
    <p>方位环以被观察者自身为准。左 L、右 R、前 A、后 P 表示解剖方向，黄色标记指向离观察者最近的方位。点击刻度可以直接切换。左侧罗盘按钮控制显隐，显示设置可切换语言和导出偏好。出图时还可单独选择是否加入方位环和使用的语言。</p>
    <p>左上角可切换视角、渲染和透视设置。半透明切片对网格做平面裁切。R 重置视图，L 开关标注，F 切换专注模式，空格播放，${exportShortcut} 导出。</p>
    <p>点击“配色”可以设置统一高亮色、沿通路渐变或逐节点指定颜色。连线默认跟随两端节点，也可设定全线颜色或单段颜色。逐节点颜色按脑区保存，单段颜色按起点和终点保存。颜色仅用于区分，不表示激活强弱。</p>
    <div class="note">${mappingNote} 四层是组织问题的一种方式，实际加工可并行或反馈。动画节奏不反映神经传导时间。仅供教学和研究构思，不能用于个体定位、诊断或治疗。</div>
    <h3>解剖数据</h3>
    <p>两侧皮层来自 <a href="https://www.templateflow.org/templates/fsaverage/" target="_blank" rel="noopener">FreeSurfer fsaverage</a>，采用 <a href="https://doi.org/10.1016/j.neuroimage.2006.01.021" target="_blank" rel="noopener">Desikan–Killiany</a> 分区。小脑、脑干和深部结构由 <a href="https://www.templateflow.org/templates/MNI152NLin2009cAsym/atlases/DKT31/" target="_blank" rel="noopener">Mindboggle DKT31</a> 与 ICBM 152 2009c 图谱处理而成。两套群体模板仅近似对齐。应用包的 ${windows?'resources/app/web/licenses':'Resources/web/licenses'} 目录收录了数据说明、修改记录和许可。</p>
    ${references(['inference'])}`
  }else if(type==='export'){
    title='导出图像'
    body=`<div class="preview"><img id="preview" alt="导出预览"></div>
    <label class="form-line">图像格式<select id="format"><option value="png">PNG</option><option value="jpg">JPEG</option>${saveImage?'<option value="tiff">TIFF</option>':'<option value="webp">WebP</option>'}</select></label>
    <label class="form-line">图像宽度<select id="resolution">${[1600,2560,3840].map(n=>`<option value="${n}" ${n===2560?'selected':''}>${n} × ${Math.round(n*surface.clientHeight/surface.clientWidth)} px</option>`).join('')}</select></label>
    <label class="form-line">背景<select id="bg"><option value="dark">深色</option><option value="light">浅色</option><option value="transparent">透明</option></select></label>
    <label class="form-line">脑区文字标注<input id="exportLabels" type="checkbox" ${brain.settings.labels?'checked':''}></label>
    <label class="form-line" id="exportTextRow">脑区标注语言${textSelect("exportText",brain.settings.labelLanguage)}</label>
    <label class="form-line">包含方位环<input id="exportCompass" type="checkbox" ${brain.settings.exportCompass?"checked":""}></label>
    <label class="form-line" id="exportLanguageRow">方位环语言${languageSelect("exportLanguage",brain.settings.language)}</label>
    <small class="hint">按当前视角和裁切导出。用于发表时，请注明模板来源和功能关联的示意性质。</small>`
    foot=button('save','',icon('download')+'保存图像','primary')
  }else return
  dialog.className=(wide?'wide ':'')+(custom?.editor?'editing':'')
  panel.innerHTML=`<div class="modal-head">${panelStack.length>1?button('prev','',icon('left'),'square','aria-label="返回"'):''}<h2>${title}</h2>${button('close','',icon('close',20),'square','aria-label="关闭"')}</div><div class="modal-body">${body}</div>${foot?`<div class="modal-foot">${foot}</div>`:''}`
  if(!dialog.open)dialog.showModal()
  custom?.bind?.()
  if(type==='export'){
    for(const el of $$('#bg,#format,#exportLabels,#exportCompass,#exportLanguage,#exportText'))el.onchange=updatePreview
    updatePreview()
  }
}
function updatePreview(){
  $('#exportTextRow').hidden=!$('#exportLabels').checked
  const jpg=$('#format').value==='jpg'
  $('#bg option[value="transparent"]').disabled=jpg
  if(jpg&&$('#bg').value==='transparent')$('#bg').value='light'
  $('#exportLanguageRow').hidden=!$('#exportCompass').checked
  brain.settings.exportCompass=$('#exportCompass').checked
  persistDirection()
  preview=brain.exportImage(800,$('#bg').value,$('#exportLabels').checked,$('#exportCompass').checked,$('#exportLanguage').value,$('#exportText').value)
  $('#preview').src=preview.toDataURL()
}
async function save(){
  const btn=$('[data-act="save"]')
  btn.disabled=true
  try{
    const canvas=brain.exportImage(+$('#resolution').value,$('#bg').value,$('#exportLabels').checked,$('#exportCompass').checked,$('#exportLanguage').value,$('#exportText').value)
    const fmt=$('#format').value
    const dataURL=canvas.toDataURL('image/'+({jpg:'jpeg',tiff:'png'}[fmt]||fmt),.956)
    if(dataURL==='data:,'||fmt==='webp'&&!dataURL.startsWith('data:image/webp'))throw Error('format')
    const filename=`Neurarium-${(solo||route?.name||'脑区视图').replace(/[\/\\:\u0000-\u001f]/g,'-').slice(0,50)}-${Date.now()}.${fmt}`
    if(saveImage){
      const result=saveImage.postMessage({filename,dataURL})
      // macOS calls onNativeSave directly when its panel closes.
      if(windows){
        const status=await result
        if(btn.isConnected)window.onNativeSave(status)
      }
    }else {
      const a=document.createElement('a')
      a.href=dataURL;a.download=filename;a.click()
      dialog.close()
      toast('已生成 '+canvas.width+' × '+canvas.height+' 图像')
    }
  }catch(e){
    console.error(e)
    btn.disabled=false;btn.textContent='导出失败，请更换尺寸或格式'
  }
}
window.onNativeSave=status=>{
  if(status==='saved'){dialog.close();toast('图像已保存')}
  else if($('[data-act="save"]')){
    $('[data-act="save"]').disabled=false
    if(status==='error')$('[data-act="save"]').textContent='保存失败，请重试'
  }
}
window.openExport=()=>{
  if(dialog.open)return
  brain.stop()
  showPanel('export')
}
dialog.addEventListener('close',()=>{panelStack=[];preview=null;$('#dialog-body').innerHTML='';research.reset()})
dialog.addEventListener('cancel',e=>{if(research.leave())e.preventDefault()})
dialog.addEventListener('click',e=>{if(e.target===dialog&&!research.leave())dialog.close()})
function action(act,id){
  switch(act){
    case 'axis':brain.settings.axis=+id;brain.settings.cut=0;sliceUI();brain.invalidate();break
    case 'label':case 'options':case 'style':case 'view':menu(act);break
    case 'setLanguage':brain.settings.labelLanguage=id;brain.settings.labels=true;persistDirection();brain.invalidate();break
    case 'resetLayout':hideMenus();brain.labelPositions={};savePositions({});brain.invalidate();toast('已恢复当前情境的自动布局');break
    case 'setView':brain.move(id,true);break
    case 'setStyle':
      brain.style=+id
      if(brain.style===3){sliceUI();brain.move(['right','front','top'][brain.settings.axis],true)}
      brain.invalidate();break
    case 'plus':brain.magnify(1.16);break
    case 'minus':brain.magnify(1/1.16);break
    case 'reset':brain.move('iso',true);break
    case 'ring':brain.settings.compass=!brain.settings.compass;persistDirection();brain.invalidate();break
    case 'colors':colors.toggle();break
    case 'labels':brain.settings.labels=!brain.settings.labels;brain.invalidate();break
    case 'focus':document.body.classList.toggle('focused');brain.invalidate();break
    case 'layer':current=current===+id?-1:+id;renderLayers();$('.layer-body')?.scrollTo(0,0);break
    case 'group':groups[current]=+id;renderLayers();$('.layer-body')?.scrollTo(0,0);break
    case 'tag':toggle(id);break
    case 'applyTag':{
      const t=tagById[id]
      current=t.layer;groups[current]=t.group;resetSearch();toggle(id);dialog.close()
      $('.tag[data-id="'+id+'"]')?.scrollIntoView({block:'nearest'})
      break
    }
    case 'remove': toggle(id);showPanel('selection',null,false);break
    case 'clear':chosen.clear();solo=route=null;resetSearch();refresh();break
    case 'cancelSearch':resetSearch();break
    case 'play':brain.play();break
    case 'playScene':dialog.close();if(brain.playing)brain.stop();brain.play();break
    case 'applyPath':if(getPath(id))applyPath(getPath(id));else toast('无法载入，情境可能已移除');dialog.close();break
    case 'backToTags':solo=null;refresh();break
    case 'locate':solo=id;dialog.close();resetSearch();brain.move(regions[id].xyz[0]>0?'right':'iso',true);refresh();break
    case 'close':dialog.close();break
    case 'prev':goBack();break
    case 'export':window.openExport();break
    case 'save':save();break
    default:showPanel(act,id)
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]')
  if(!e.target.closest('.menu-holder')||b?.dataset.act.startsWith('set'))hideMenus()
  if(b&&!b.disabled)action(b.dataset.act,b.dataset.id)
})
input.addEventListener('input',renderSearch)
document.addEventListener('keydown',e=>{
  if(dialog.open)return
  if(e.key==='Escape'){hideMenus();colors.close();resetSearch();document.body.classList.remove('focused');return}
  if(e.metaKey||e.ctrlKey){if(e.key.toLowerCase()==='s'){e.preventDefault();window.openExport()}return}
  if(e.target===input){if(e.key==='Enter')$('#results:not([hidden]) button')?.click();return}
  if(e.target.closest('input,select')){if(e.key==='Enter')e.target.blur();return}
  if(e.key==='/'){e.preventDefault();document.body.classList.remove('focused');input.focus();return}
  if(e.key===' '&&e.target.closest('button'))return
  const op={r:'reset',f:'focus',l:'labels',' ':'play','=':'plus','+':'plus','-':'minus'}[e.key.toLowerCase()]
  if(op){e.preventDefault();action(op)}
})
const labelNames={zh:'中文',en:'English',both:'中英双语',abbr:'仅缩写'}
try{
  brain=new Brain(surface,{
    layout:savePositions,
    render:currentView,play:showPlay,tooltip,
    select:info=>info.edge?showPanel('edgeNote',info.edge):info.id?showPanel('region',info.id):showPanel('anatomy',info)
  })
  readDirection()
  colors=createColors(brain)
  research=createResearch({show:showPanel,back:goBack,close:()=>dialog.close(),apply:applyPath,selection:viewSelection,toast,onData:receiveData})
  $('#model-name').innerHTML='<i></i><b>fsaverage</b> 成人平均脑模板'
  $('#loading').hidden=true
  applyPath(pathways[0]);research.start()
}catch(e){
  console.error(e)
  const loading=$('#loading')
  loading.hidden=false
  loading.textContent='脑图谱载入失败，请检查模型资源和 WebGL 2 支持。'
  if(windows?.retryRendering&&/WebGL context/i.test(e.message)){
    loading.classList.add('retry')
    loading.innerHTML='<h3>无法启动三维显示</h3><p>当前显卡或驱动无法启用 WebGL 2。可改用处理器绘制脑图，旋转和导出可能会慢一些。此设置仅对本次重启生效。</p><button class="primary">使用软件渲染重启</button>'
    const retry=loading.querySelector('button')
    retry.onclick=async()=>{
      retry.disabled=true
      try{await windows.retryRendering()}
      catch{retry.disabled=false;retry.textContent='重启失败，请重试'}
    }
  }
}


function languageSelect(id,language){
  return `<select id="${id}">${[['both','中英双语'],['zh','中文'],['en','English']].map(([value,text])=>`<option value="${value}" ${language===value?'selected':''}>${text}</option>`).join('')}</select>`
}
function persistDirection(){
  const {compass,language,exportCompass,labelLanguage}=brain.settings
  try{localStorage.setItem('neuroscope.orientation',JSON.stringify({compass,language,exportCompass,labelLanguage}))}catch{}
}
function readDirection(){
  try{
    const data=JSON.parse(localStorage.getItem('neuroscope.orientation'))
    if(!data)return
    if(Object.hasOwn(labelNames,data.labelLanguage))brain.settings.labelLanguage=data.labelLanguage
    for(const k of ['compass','exportCompass'])if(typeof data[k]==='boolean')brain.settings[k]=data[k]
    if(['both','zh','en'].includes(data.language))brain.settings.language=data.language
  }catch{}
}


function goBack(){
  panelStack.pop()
  if(!panelStack.length){dialog.close();return}
  showPanel(...panelStack.at(-1),false)
}
function textSelect(id,language){
  return `<select id="${id}">${Object.entries(labelNames).map(([key,name])=>`<option value="${key}" ${key===language?'selected':''}>${name}</option>`).join('')}</select>`
}
function viewSelection(){
  const nodes=(solo?[solo]:route?route.nodes:resolved()).slice(0,12)
  return {nodes,tags:solo?[]:[...chosen],layout:Object.fromEntries(Object.entries(brain.labelPositions).filter(([k])=>nodes.includes(k)))}
}
function layoutKey(){
  return 'neuroscope.layout.'+(solo?'region.'+solo:route?route.id:'tags.'+[...chosen].sort().join('.'))
}
function positionsForView(){
  if(!solo&&route?.libraryId)return structuredClone(route.layout)
  try{return layoutFor(JSON.parse(localStorage.getItem(layoutKey())||'{}'))}catch{return {}}
}
function savePositions(positions){
  if(!solo&&route?.libraryId){
    const previous=route.layout
    const next=layoutFor(positions,route.nodes)
    route={...route,layout:next}
    research.layout(route.id,previous,next)
    return
  }
  try{
    if(Object.keys(positions).length)localStorage.setItem(layoutKey(),JSON.stringify(positions))
    else localStorage.removeItem(layoutKey())
  }catch{toast('标注位置仅在当前视图中有效，无法写入本地存储。')}
}
function receiveData(data,old,origin){
  if(route?.libraryId){
    const p=data.scenes.find(item=>item.id===route.id)
    if(!p){route=null;solo=null;chosen.clear();refresh()}
    else if(JSON.stringify(p)!==JSON.stringify(route)){
      const sameTags=JSON.stringify(p.tags)===JSON.stringify(route.tags)
      if(!sameTags&&!solo)applyPath(p)
      else {route=p;refresh()}
    }
  }
  if(input.value)renderSearch()
  if(origin==='external'&&old.revision>0&&!dialog.open&&data.request?.nonce===old.request?.nonce)toast('自建情境库已同步')
}

