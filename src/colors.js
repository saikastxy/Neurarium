import { newPalette, sanitizePalette, paletteFor } from './palette'
import { regions } from './knowledge'
import { icon } from './icons'

const swatches=['#ffea30','#ff934c','#fa5f65','#ff79ce','#b38aff','#609dff','#43dce6','#79e584','#ffffff','#191c23']
const gradients=[['#ffea30','#ff674f'],['#57dfeb','#7462fc'],['#72eb9c','#387eff'],['#ff90b4','#7559f1'],['#ffe55b','#19b7bb']]
const tabs=(name,p,options)=>`<div class="color-tabs">${options.map(([key,title])=>`<button data-mode="${name}" data-value="${key}" aria-pressed="${p[name]===key}">${title}</button>`).join('')}</div>`
const asGradient=colors=>colors.length<2?colors[0]||'#ffea30':'linear-gradient(110deg,'+colors.join(',')+')'
const segment=(path,i)=>path[i]+'>'+path[i+1]
function picker(label,kind,key,value){
  return `<div class="picker" data-kind="${kind}" data-key="${key}">
    <span>${label}</span><input type="text" aria-label="${label}色值" maxlength="7" spellcheck="false" value="${value.toUpperCase()}">
    <input type="color" value="${value}" aria-label="${label}颜色">
    </div>`
}
export function createColors(brain){
  const panel=document.getElementById('palette-panel')
  const trigger=document.getElementById('colors')
  const key='neuroscope.palette'
  let palette=newPalette()
  try {palette=sanitizePalette(JSON.parse(localStorage.getItem(key)||'{}'))}catch{}
  const render=(ids,path,focus)=>{
    const {colors,lines}=paletteFor(palette,ids,path)
    brain.lines=lines
    brain.update(ids,path,focus,colors)
    const active=ids.length?ids.map(id=>colors[id]):[palette.solid]
    trigger.querySelector('i').style.background=asGradient(active)
    document.querySelectorAll('.chain .node').forEach((node,i)=>{
      const shade=colors[path[i]]
      if(shade)node.style.setProperty('--node',shade)
    })
    document.querySelectorAll('.chain .connector').forEach((el,i)=>{
      if(!lines[i])return
      el.style.background=asGradient(lines[i])
      el.style.setProperty('--end',lines[i][1])
    })
    if(!panel.hidden)updateStrips()
  }
  function updateStrips(){
    const nodes=panel.querySelector('#node-preview')
    if(nodes)nodes.style.background=asGradient(brain.ids.length?brain.ids.map(id=>brain.colors[id]):[palette.solid])
    const links=panel.querySelectorAll('.segment-preview')
    links.forEach((el,i)=>{el.style.background=asGradient(brain.lines[i]||[])})
  }
  function change(rebuild=false){
    try{localStorage.setItem(key,JSON.stringify(palette))}catch{}
    if(brain.playing)brain.stop()
    render(brain.ids,brain.path,brain.focus)
    if(rebuild)refreshPanel(true)
  }
  function close(){
    panel.hidden=true
    trigger.setAttribute('aria-pressed','false')
    document.getElementById('sidebar').classList.remove('color-open')
  }
  function toggle(){
    if(!panel.hidden&&!document.body.classList.contains('focused')){close();return}
    document.body.classList.remove('focused')
    document.getElementById('sidebar').classList.add('color-open')
    panel.hidden=false
    trigger.setAttribute('aria-pressed','true')
    refreshPanel()
  }
  function refreshPanel(preserve=false){
    if(panel.hidden)return
    const scroll=preserve?panel.querySelector('.palette-content')?.scrollTop||0:0
    const p=palette,{ids,path,colors,lines}=brain
    const preset=swatches.map(hex=>`<button title="${hex}" aria-label="使用 ${hex}" data-swatch="${hex}" style="background:${hex}"></button>`).join('')
    const sample=gradients.map(([a,b],i)=>`<button data-gradient="${i}" title="${a} → ${b}" aria-label="渐变方案 ${i+1}" style="background:${asGradient([a,b])}"></button>`).join('')
    const lineOptions=lines.map(([a,b],i)=>{
      const label=path[i]+' → '+path[i+1],item=segment(path,i)
      return `<div class="link-setting"><i class="segment-preview"></i>${picker(label,'segments',item,p.segments[item]||a)}
       <button data-follow="${item}" title="恢复跟随两端节点" aria-label="${label} 恢复跟随" ${p.segments[item]?'':'disabled'}>${icon('reset',14)}</button></div>`
    }).join('')
    panel.innerHTML=`<div class="section-title"><h1>图谱配色</h1><button class="square" aria-label="关闭配色" data-close>${icon('close',20)}</button></div>
    <div class="palette-content">
      <h3>脑区高亮</h3>
      ${tabs('mode',p,[['solid','统一颜色'],['gradient','通路渐变'],['custom','逐节点']])}
      <div id="node-preview"></div>
      ${p.mode==='solid'?picker('高亮色','solid','',p.solid)+`<div class="swatches">${preset}</div>`:p.mode==='gradient'?
        `<div class="swatches gradient">${sample}</div>${picker('起点','start','',p.start)}${picker('终点','end','',p.end)}<button class="reverse" data-reverse>${icon('reset',14)}反转渐变</button><p>${path.length?'沿通路顺序分配颜色，其他关联脑区保留统一色。':'当前没有通路，按脑区列表顺序分配颜色。'}</p>`:
        (ids.map(id=>picker(id+' · '+regions[id].name,'nodes',id,colors[id])).join('')||'<p>选择功能标签后可以逐个设置脑区颜色。</p>')}
      <h3>通路连线</h3>
      ${tabs('lineMode',p,[['follow','随节点'],['solid','统一颜色'],['custom','分段设置']])}
      ${p.lineMode==='solid'?picker('线条色','line','',p.line):
        p.lineMode==='follow'?'<p>每段连线从起点颜色过渡到终点颜色，箭头与连线同步。</p>':
        lineOptions?lineOptions+'<p>未指定的线段跟随节点颜色。点右侧还原按钮可取消该段的独立颜色。</p>':'<p>载入通路后可以按段设置线条颜色。</p>'}
      <p class="hint">点击色块选色，也可输入十六进制色值。改动会同步到导出图像。</p>
    </div>
    <div class="palette-bottom"><button data-default>${icon('reset',15)}恢复默认配色</button><button class="primary" data-close>完成</button></div>`
    panel.querySelector('.palette-content').scrollTop=scroll
    updateStrips()
  }
  panel.addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    const d=btn.dataset
    if('close'in d){close();return}
    if('default'in d)palette=newPalette()
    else if('mode'in d){
      if(d.mode==='mode'&&d.value==='custom'&&palette.mode!=='custom'){
        for(const id of brain.ids)palette.nodes[id]??=brain.colors[id]
      }
      palette[d.mode]=d.value
    }else if('swatch'in d)palette.solid=d.swatch
    else if('gradient'in d)[palette.start,palette.end]=gradients[+d.gradient]
    else if('reverse'in d)[palette.start,palette.end]=[palette.end,palette.start]
    else if('follow'in d)delete palette.segments[d.follow]
    else return
    change(true)
  })
  function input(e){
    const el=e.target.closest('.picker')
    if(!el)return
    const {kind,key}=el.dataset
    let hex=e.target.value.trim()
    if(!hex.startsWith('#'))hex='#'+hex
    if(!/^#[0-9a-f]{6}$/i.test(hex)){
      if(e.type==='change')refreshPanel(true)
      return
    }
    if(key)palette[kind][key]=hex
    else palette[kind]=hex
    if(e.target.type==='color'||e.type==='change')el.querySelector('input[type=text]').value=hex.toUpperCase()
    if(e.target.type==='text')el.querySelector('input[type=color]').value=hex.toLowerCase()
    if(kind==='segments')el.parentNode.querySelector('button').disabled=false
    change()
  }
  panel.addEventListener('input',input)
  panel.addEventListener('change',input)
  return {render,refreshPanel,close,toggle}
}

