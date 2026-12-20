import { ringGeometry, directions } from './orientation'
import { layoutLabels, measureLabel } from './label-layout'
const tau=2*Math.PI
const yellow='#ffec30'
function stroke(c,pts,color,width=1) {
  c.beginPath()
  for(const [x,y] of pts)c.lineTo(x,y)
  c.strokeStyle=color
  c.lineWidth=width
  c.stroke()
}
function circle(c,x,y,r,color,outline=false){
  c.beginPath();c.arc(x,y,r,0,tau)
  if(outline){c.strokeStyle=color;c.lineWidth=1;c.stroke()}
  else {c.fillStyle=color;c.fill()}
}
export function drawGround(c,brain,compass=brain.settings.compass,bg='dark'){
  const {w,h,settings}=brain
  c.save()
  // Sparse registration marks and a calibrated horizontal orbit.
  const unit=86
  if(settings.grid&&bg==='dark')for(let x=w*.5%unit;x<w;x+=unit){
    for(let y=h*.5%unit;y<h;y+=unit){
      stroke(c,[[x-3,y],[x+3,y]],'#b2c2cf30')
      stroke(c,[[x,y-3],[x,y+3]],'#b2c2cf30')
    }
  }
  if(!compass){c.restore();return}
  const light=bg!=='dark'
  const {rx,ry,cx,cy,locate}=ringGeometry(brain)
  c.translate(cx,cy)
  c.save()
  c.scale(1,.22)
  const shadow=c.createRadialGradient(0,0,0,0,0,rx)
  shadow.addColorStop(0,'#000a')
  shadow.addColorStop(1,'#0000')
  if(!light){c.fillStyle=shadow;c.fillRect(-rx,-rx,rx*2,rx*2)}
  c.restore()
  function ring(mult,color,dashed=false){
    c.setLineDash(dashed?[3,6]:[])
    c.beginPath()
    c.ellipse(0,0,rx*mult,ry*mult,0,0,tau)
    c.strokeStyle=color;c.lineWidth=1;c.stroke()
    c.setLineDash([])
  }
  ring(.83,light?'#2636476b':'#c5d4de47',true)
  ring(1.09,light?'#26364755':'#c5d4de24')
  for(let i=0;i<144;i++){
    const pt=locate(i*tau/144)
    const x=pt.x-cx,y=pt.y-cy
    const mult=i%12===0?1.09:i%3===0?1.054:1.026
    stroke(c,[[x*.98,y*.98],[x*mult,y*mult]],light?'#273343a9':i%36===0?'#ffef55b3':'#c5d4de75',i%12===0?1.3:1)
  }
  c.restore()
}
export function drawAxes(c,{camera,w,h,scale,zoom,style,settings}){
  c.save()
  const m=camera.matrixWorldInverse.elements
  c.translate(59,h-50)
  c.textAlign='center';c.textBaseline='middle'
  c.font='bold 11px "Arial","Microsoft YaHei",sans-serif'
  for(let i of [0,1,2].sort((i,j)=>m[i*4+2]-m[j*4+2])){
    const x=m[i*4]*28,y=-m[i*4+1]*28
    if(Math.hypot(x,y)<4)continue
    const color=i===2?yellow:'#bec3c6'
    stroke(c,[[0,0],[x,y]],color,1.2)
    circle(c,x,y,2,color)
    const offset=1+10/Math.hypot(x,y)
    c.fillStyle=color;c.fillText((settings.language==='zh'?['右','前','上']:['R','A','S'])[i],x*offset,y*offset)
  }
  circle(c,0,0,3,'white')
  c.restore()
  c.save()
  if(style!==3){
    c.translate(w-27,h-28)
    const mm=scale<2.7?30:scale>6?10:20,l=mm*scale
    c.textAlign='right';c.font='11px Menlo,monospace'
    c.fillStyle='#b8bcbf';c.fillText(mm+' mm',0,-9)
    stroke(c,[[-l,-5],[-l,0],[0,0],[0,-5]],'#b8bcbf')
    stroke(c,[[-l/2,-3],[-l/2,0]],'#b8bcbf')
    c.fillStyle='#8d9397';c.fillText(Math.round(zoom*100)+'%',-l-12,0)
  }
  c.restore()
}

function labelObstacles(brain) {
  const {w,h,style} = brain
  const reserved = [
    {x:0,y:0,w:Math.min(w,545),h:65},
    {x:w-74,y:0,w:74,h:62},
    {x:0,y:h/2-106,w:70,h:212},
    {x:0,y:h-96,w:104,h:96},
    {x:100,y:h-62,w:205,h:62},
    {x:w-(style===3?410:174),y:h-61,w:style===3?410:174,h:61},
  ]
  // Reserve the widest compass caption in all modes, including an export
  // where the compass is toggled independently of the live view.
  const {cx,cy,locate}=ringGeometry(brain)
  for(const d of directions){
    const {x,y}=locate(d.angle)
    reserved.push({x:x+(x-cx)*.075-35,y:y+(y-cy)*.22-12,w:70,h:24})
  }
  return reserved
}

function placedLabels(brain,markers,language){
  const {w,h,labelPositions:positions,draggedLabel:dragging}=brain
  const visible=markers.filter(m=>m.x>0&&m.x<w&&m.y>0&&m.y<h).slice(0,12)
  const notes=visible.map(m=>!!String(brain.notes?.[m.id]??'').trim())
  const key=JSON.stringify([w,h,language,brain.style,brain.az,brain.elv,dragging,
    visible.map(m=>[m.id,m.x,m.y,positions[m.id]]),notes])
  if(brain.labelPlan?.key===key)return brain.labelPlan.result
  // Always measure in the live canvas's CSS coordinate system. Pixel density,
  // background and export scale must never choose new sides or line breaks.
  const ctx=brain.overlay.getContext('2d')
  ctx.save()
  const measure=(text,font)=>{ctx.font=font;return ctx.measureText(text).width}
  const boxes=visible.map((m,i)=>measureLabel(m,language,w,h,notes[i],measure,visible.length))
  ctx.restore()
  const obstacles=labelObstacles(brain)
  const result=layoutLabels(boxes,{w,h,positions,obstacles,dragging})
  brain.labelPlan={key,result,obstacles}
  return result
}
function brightness(hex){
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).reduce((s,v,i)=>s+v*[.26,.62,.12][i],0)
}
const inkOn=hex=>brightness(hex)>143?'#151719':'#ffffff'
export function drawOverlay(c,brain,labels,exporting,light,labelLanguage=brain.settings.labelLanguage){
  const {w,h,markers,path,track,focus}=brain
  const playing=brain.playing&&!exporting
  const color=id=>brain.colors[id]||yellow
  const hits=[],linkHits=[]
  const selection=path.length?markers.filter(m=>path.includes(m.id)||m.id===focus):markers
  const active=playing?track[Math.floor(brain.progress)]?.id:focus
  const placements=labels?placedLabels(brain,selection,labelLanguage):[]
  c.save()
  c.lineJoin='round'
  c.textBaseline='middle'
  for(const {m,points} of placements) {
    stroke(c,points,light?'#ffffffc0':'#0c0e1177',2.5)
    stroke(c,points,active===m.id?color(m.id):light?'#34373a':'#eef1f4bd',1)
  }
  // Quadratic links are a display convention, not reconstructed fibres.
  for(let i=1;i<track.length;i++){
    const a=track[i-1],b=track[i],dx=b.x-a.x,dy=b.y-a.y
    const dist=Math.hypot(dx,dy)
    const curve=Math.min(.23,42/(dist||1))
    const x=(a.x+b.x)/2+dy*curve,y=(a.y+b.y)/2-dx*curve
    const sample=t=>[(1-t)**2*a.x+2*t*(1-t)*x+t*t*b.x,(1-t)**2*a.y+2*t*(1-t)*y+t*t*b.y]
    c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(x,y,b.x,b.y)
    const [start,end]=brain.lines[i-1]
    const gradient=c.createLinearGradient(a.x,a.y,b.x,b.y)
    gradient.addColorStop(0,start);gradient.addColorStop(1,end)
    const edge=brightness(start)+brightness(end)<156?'#ffffffa0':'#1012199e'
    c.lineWidth=4.5;c.strokeStyle=edge;c.stroke()
    c.lineWidth=2.5;c.strokeStyle=gradient;c.stroke()
    const pair=a.id+'>'+b.id
    if(!exporting&&brain.edgeNotes?.[pair]){
      const [px,py]=sample(.51)
      if(dist>45){
        circle(c,px,py,8,'#191e23')
        circle(c,px,py,8,'#97d6ff',true)
      }
      for(let j=1;j<16;j++){
        const [x0,y0]=sample(j/16)
        linkHits.push({x:x0-7,y:y0-7,w:14,h:14,edge:pair,text:brain.edgeNotes[pair].text})
      }
    }
    if(dist>57||(brain.edgeNotes?.[pair]&&dist>45)){
      c.save();c.translate(...sample(.51));c.rotate(Math.atan2(dy,dx))
      c.fillStyle='rgb('+[1,3,5].map(k=>(parseInt(start.slice(k,k+2),16)+parseInt(end.slice(k,k+2),16))>>1).join(',')+')'
      c.beginPath();c.moveTo(6,0);c.lineTo(-5,-4.5);c.lineTo(-5,4.5);c.closePath()
      c.lineWidth=.65;c.strokeStyle=edge;c.stroke();c.fill();c.restore()
    }
    if(playing&&Math.floor(brain.progress)===i-1){
      const [px,py]=sample(Math.min(1,Math.max(0,(brain.progress%1-.20)*1.25)))
      c.save();c.shadowBlur=12;c.shadowColor=end;circle(c,px,py,5,'#fff');c.restore()
    }
  }
  if(labels||path.length){
    for(const {x,y,id} of [...selection].reverse()){
      const r=active===id?9:6
      const accent=color(id)
      circle(c,x,y,r+4,inkOn(accent)+'bb')
      circle(c,x,y,r+3,accent,true)
      circle(c,x,y,r,accent)
      circle(c,x,y,2.1,inkOn(accent))
      if(active===id)circle(c,x,y,r+(playing?6+12*(brain.progress%1):7),accent,true)
      hits.push({x:x-11,y:y-11,w:22,h:22,id})
    }
  }
  for(const {m,x,y,w:width,h:height,points,rows,codeFont,line,pad,note} of placements){
    const on=m.id===active, moving=!exporting&&brain.draggedLabel===m.id
    const accent=color(m.id)
    const ink=on?inkOn(accent):light?'#151719':'#f7f8f9'
    c.fillStyle=on?accent:light?'#fffffff2':'#161819f2'
    c.fillRect(x,y,width,height)
    c.strokeStyle=moving?yellow:on?accent:light?'#0004':'#e8ebed55'
    c.lineWidth=moving?1.5:1
    c.strokeRect(x+.5,y+.5,width-1,height-1)
    const [ex,ey]=points[points.length-1]
    c.fillStyle=accent
    c.fillRect(ex-2,ey-3,5,6)
    const left=x+pad, center=y+height/2
    const first=center-(Math.max(rows.length,1)-1)*line/2
    c.font=codeFont
    c.fillStyle=on?ink:light&&brightness(accent)>150?'#353633':!light&&brightness(accent)<93?'#f7f8f9':accent
    c.fillText(m.id,left,(labelLanguage==='en'?center:first)+.65)
    for(const [i,row] of rows.entries()){
      c.font=row.font
      c.fillStyle=labelLanguage==='both'&&i&&!on?(light?'#465160':'#bec7d0'):ink
      c.fillText(row.text,left+row.indent,first+i*line+.65)
    }
    if(note){
      // Bookmark indicates that evidence or a personal note is attached.
      const bx=x+width-pad-3, by=first
      c.beginPath()
      c.moveTo(bx-3,by-4);c.lineTo(bx+3,by-4);c.lineTo(bx+3,by+4)
      c.lineTo(bx,by+2);c.lineTo(bx-3,by+4);c.closePath()
      c.fillStyle=on?ink:light?'#395980':'#97d6ff'
      c.fill()
    }
    hits.unshift({id:m.id,x,y,w:width,h:height,label:true,note})
  }
  c.restore()
  return hits.concat(linkHits)
}

