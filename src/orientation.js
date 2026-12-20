// Azimuth measures camera position from anatomical anterior towards right.
// Orthographic camera right = (-cos az, sin az, 0) in subject RAS coordinates.
const half=Math.PI/2
export const directions=[
  {view:'front',label:'前',abbr:'A',angle:0},
  {view:'right',label:'右',abbr:'R',angle:half},
  {view:'back',label:'后',abbr:'P',angle:Math.PI},
  {view:'left',label:'左',abbr:'L',angle:-half}
]
export function bearing(az,elv,language='zh'){
  const side=Math.sin(az),front=Math.cos(az)
  const lr=Math.abs(side)<.19?'':side<0?'左':'右'
  const ap=Math.abs(front)<.19?'':front<0?'后':'前'
  const vertical=Math.abs(elv)<.16?'':elv<0?'下':'上'
  if(language==='en'){
    if(Math.abs(elv)>1.40)return elv>0?'Top view':'Bottom view'
    const words={左:'Left',右:'Right',前:'Anterior',后:'Posterior',上:'Above',下:'Below'}
    return [lr,ap,vertical].filter(Boolean).map(ch=>words[ch]).join(' · ')
  }
  if(Math.abs(elv)>1.40)return elv>0?'正上方 · 俯视':'正下方 · 仰视'
  const hemisphere=lr?lr+'半球':'双侧'
  const facing=ap+vertical
  return hemisphere+(facing?' · '+facing+'方':' · 外侧')
}
export function ringGeometry({w,h,style,az,elv}){
  const scale=Math.min(w/288,(h-60)/174)
  const rx=Math.min(w*.375,scale*103),ry=rx*.15
  const pole=Math.abs(elv)>1.4
  const cx=w/2,cy=Math.min(h/2+scale*55+5,h-ry*1.22-(style===3?68:26))
  const verticalSign=elv<0?-1:1
  const locate=angle=>{
    const x=Math.sin(az-angle),depth=Math.cos(az-angle)
    return {x:cx+x*rx,y:cy+depth*ry*verticalSign,depth}
  }
  return {rx,ry,cx,cy,locate,pole,style}
}
export function drawDirections(c,brain,language=brain.settings.language,light=false){
  const {w,elv}=brain
  const {cx,cy,rx,ry,locate,pole}=ringGeometry(brain)
  const list=directions.map(d=>({...d,...locate(d.angle)}))
  const max=Math.max(...list.map(d=>d.depth))
  const hits=[]
  c.save()
  // A fine continuous rim keeps the far direction label visually tied to
  // the compass even if the hemisphere occludes the back of the scale.
  c.beginPath()
  c.ellipse(cx,cy,rx*.98,ry*.98,0,0,Math.PI*2)
  c.strokeStyle=light?'#15273670':'#d0dae055'
  c.lineWidth=.9
  c.stroke()
  c.textBaseline='middle';c.textAlign='center'
  const size=w<800?12:13
  for(const {x,y,depth,view,label,abbr} of list){
    const near=!pole&&depth>=max-.01
    const width=language==='both'?size*3.2:language==='en'?size*5:28
    const tx=x+(x-cx)*.075,ty=y+(y-cy)*.22
    const accent=near?'#ffeb32':'#d4d9de'
    c.fillStyle=near?'#ffeb32':light?'#fffffff2':'#16191ce8'
    c.fillRect(tx-width/2,ty-10,width,20)
    c.strokeStyle=light?'#62666a':near?'#ffeb32':'#aab5bb88'
    c.lineWidth=.75;c.strokeRect(tx-width/2,ty-10,width,20)
    c.fillStyle=near||light?'#151617':accent
    c.font='600 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif'
    if(language==='both'){
      c.fillText(label,tx-6,ty+.6)
      c.font='600 11px Arial'
      c.fillStyle=near?'#474112':light?'#59616a':'#a1a9b0'
      c.fillText(abbr,tx+9,ty+.5)
    }else if(language==='en'){
      c.font='600 12px Arial'
      c.fillText({front:'Anterior',back:'Posterior',left:'Left',right:'Right'}[view],tx,ty+.5)
    }else c.fillText(label,tx,ty+.6)
    hits.push({view,x:tx-width/2-2,y:ty-12,w:width+4,h:24})
  }
  if(!pole){
    const py=cy+(elv<0?-1:1)*ry*.98
    c.translate(cx,py)
    if(elv<0)c.rotate(Math.PI)
    c.fillStyle=light?'#9b7300':'#ffeb32'
    c.beginPath();c.moveTo(0,-3);c.lineTo(-5,6);c.lineTo(5,6);c.fill()
  }
  c.restore()
  return hits
}

