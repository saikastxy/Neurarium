import {applyHeat} from './heat'
import * as T from 'three'
import { regions } from './knowledge'
import { drawOverlay, drawGround, drawAxes } from './overlay'
import { drawDirections } from './orientation'
import { fitLabel } from './label-layout'
import { altKeyName } from './desktop'

export const views = {
  iso:['轴测视图',-1.94,.34], left:['左侧视图',-Math.PI/2,0],
  right:['右侧视图',Math.PI/2,0], front:['前方视图',0,0],
  back:['后方视图',Math.PI,0], top:['顶视图',Math.PI,Math.PI/2-.001],bottom:['底视图',0,-Math.PI/2+.001]
}
export const styles = ['3D 灰模','扁平学术','高对比度','半透明切片']
const vertexShader = `
attribute float occlusion,heat;
attribute vec3 heatColor;
varying vec3 vTint;
varying vec3 vN, vP, vView;
varying float vAO, vHeat;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  vView=mv.xyz;
  vP=position;
  vN=normalMatrix*normal;
  vAO=occlusion;
  vHeat=heat;
  vTint=heatColor*heat;
  gl_Position=projectionMatrix*mv;
}`
const fragmentShader = `
varying vec3 vTint;
varying vec3 vN, vP, vView;
varying float vAO, vHeat;
uniform vec3 cutAxis;
uniform float cut;
uniform int styleId;
uniform float opacity;
uniform bool inner, pre;
uniform int nMask,planeSide;
uniform vec3 masks[14];
void main(){
  float side=dot(cutAxis,vP)-cut;
  if(styleId==3 && (planeSide==1 ? side>0.0 : side<=0.0)) discard;
  if(planeSide==0&&vHeat<.26) discard;
  if(pre){ gl_FragColor=vec4(0.); return; }
  vec3 n=normalize(vN);
  float face=clamp(abs(n.z),0.,1.);
  float rim=pow(1.-face,2.6);
  float ao=pow(clamp(vAO,0.,1.),.93);
  float diffuse=dot(n,normalize(vec3(-.45,.82,.55)))*.5+.5;
  float spec=pow(max(0.,dot(n,normalize(vec3(-.35,.5,1.)))),19.);
  float light=(.14+.70*diffuse+.10*face)*(.20+.81*ao)+.065*spec*ao;
  float opposing=max(0.,dot(n,normalize(vec3(.95,.2,-.3))));
  light+=rim*(.17+.30*opposing)*(.24+.8*ao);
  vec3 col=vec3(.94,.978,1.)*light+vec3(.018,.024,.032);
  // Interpolate premultiplied sRGB so zero-strength neighbors do not
  // introduce a black fringe. Shade every channel by the same factor.
  vec3 tint=vTint/max(vHeat,.00001);
  vec3 highlight=tint*(.72+.28*min(light,1.));
  float h=smoothstep(.08,.88,vHeat);
  if(styleId==1) {
    float l=.72+.20*smoothstep(.35,.81,ao)+.06*diffuse;
    col=vec3(.94,.975,1.)*l;
    col=mix(col,vec3(.23,.265,.30),1.-smoothstep(.02,.115,face));
    highlight=tint;
    h=smoothstep(.40,.49,vHeat);
  }else if(styleId==2){
    float l=smoothstep(.27,.82,light);
    col=mix(vec3(.025,.029,.036),vec3(.96,.98,1.),l*l);
    col+=rim*.50*ao;
    highlight=tint;
    h=smoothstep(.22,.34,vHeat);
  }else if(styleId==3){
    col=vec3(.68,.84,.94)*(.18+light*.72)+vec3(.14,.25,.32)*rim;
    if(abs(side)<1.2) col=vec3(.44,.88,1.);
  }
  if(inner) col*=vec3(.94,.96,.97);
  col=mix(col,highlight,h);
  // Give near-white and near-black patches a contrasting edge on gray matter.
  float luminance=dot(tint,vec3(.2126,.7152,.0722));
  float neutral=1.-smoothstep(.02,.18,max(tint.r,max(tint.g,tint.b))-min(tint.r,min(tint.g,tint.b)));
  float contrast=neutral*smoothstep(.30,.46,abs(luminance-.5));
  col=mix(col,vec3(1.-step(.5,luminance)),contrast*1.8*h*(1.-h));
  float alpha=inner?1.:opacity;
  if(planeSide==0) alpha=h;
  if(planeSide!=0 && !inner && nMask>0) {
    float visibility=1.;
    for(int i=0;i<14;i++){
      if(i>=nMask) break;
      vec3 delta=vView-masks[i];
      float blocked=smoothstep(1.,14.,delta.z)*(1.-smoothstep(5.,27.,length(delta.xy)));
      visibility=min(visibility,1.-.70*blocked);
    }
    alpha*=max(visibility,h*.89);
  }
  if(styleId==3) alpha*=planeSide==1?.91:.095+rim*.14;
  gl_FragColor=vec4(col,alpha);
}`

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function bytes(name) {
  const s=window.atlasData[name]
  delete window.atlasData[name]
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
  const bin=atob(s),out=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i)
  return out
}
function point(id,sign=-1) {
  const {xyz,bilateral}=regions[id], a=new T.Vector3(...xyz)
  if(bilateral) a.x=sign*Math.abs(a.x)
  return a
}
const center=new T.Vector3(0,-18,8)
function makeCanvas(parent){
  const el=document.createElement('canvas')
  parent.append(el)
  return el
}

export class Brain {
  constructor(container,cb){
    this.el=container
    this.cb=cb
    this.ground=makeCanvas(container)
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
    container.append(this.renderer.domElement)
    this.overlay=makeCanvas(container)
    this.scene=new T.Scene()
    this.camera=new T.OrthographicCamera(-100,100,100,-100,1,1100)
    this.camera.up.set(0,0,1)
    this.zoom=1
    this.pan={x:0,y:0}
    this.style=0
    this.settings={labels:true,labelLanguage:'zh',auto:true,opacity:1,grid:true,axis:0,cut:0,compass:true,language:'both',exportCompass:false}
    this.labelPositions={}
    this.notes={}
    this.view='iso'
    this.az=views.iso[1]; this.elv=views.iso[2]
    this.meshes=[]
    this.colors={}
    this.shared={
      styleId:{value:0}, opacity:{value:1},masks:{value:Array.from({length:14},()=>new T.Vector3())},
      nMask:{value:0}, cutAxis:{value:new T.Vector3(1,0,0)},cut:{value:0}
    }
    window.atlasIndex.parts.forEach(p=>this.addMesh(p))
    this.ids=[];this.path=[];this.hits=[]
    this.resizeObserver=new ResizeObserver(()=>this.invalidate())
    this.resizeObserver.observe(container)
    this.bind()
  }
  addMesh(p){
    const geo=new T.BufferGeometry()
    const buf=bytes(p.file).buffer
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(buf,0,p.vertices*3),3))
    geo.setIndex(new T.BufferAttribute(new Uint32Array(buf,p.vertices*12,p.faces*3),1))
    geo.setAttribute('occlusion',new T.BufferAttribute(p.ao?bytes(p.ao):new Uint8Array(p.vertices).fill(225),1,true))
    geo.setAttribute('heat',new T.BufferAttribute(new Float32Array(p.vertices),1))
    geo.setAttribute('heatColor',new T.BufferAttribute(new Uint8Array(p.vertices*3),3,true))
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    const labels=p.labels?bytes(p.labels):null
    const parts=[]
    // Isolate the first visible bank of each sulcus before blending the cortex.
    for(const [pass,pre] of [[1,true],[1,false],[2,true],[2,false],[0,false]]){
      const material=new T.ShaderMaterial({
        vertexShader,fragmentShader,
        uniforms:{...this.shared, inner:{value:!!p.deep},pre:{value:pre},planeSide:{value:pass}},
        colorWrite:!pre,transparent:true,depthWrite:pre||pass===0,depthTest:true,side:T.FrontSide,
      })
      const m=new T.Mesh(geo,material)
      m.renderOrder=pass===0?1.5:(pass===2?4:0)+(p.deep?0:2)+(pre?0:1)
      this.scene.add(m)
      parts.push(m)
    }
    this.meshes.push({geo,p,parts,labels})
  }
  update(ids, path,focus,colors=this.colors) {
    this.colors=colors
    this.ids=ids;this.path=path;this.focus=focus
    this.playing=false;this.progress=null
    cancelAnimationFrame(this.animation)
    applyHeat(this.meshes,ids,path,focus,colors)
    this.invalidate()
  }
  invalidate() {
    if(this.pending)return
    this.pending=requestAnimationFrame(()=>{this.pending=0;this.render()})
  }
  arrange(w,h,dpr){
    this.w=w;this.h=h
    this.dpr=dpr
    this.scale=Math.min(w/288,(h-60)/174)*this.zoom
    this.cx=w*.5+this.pan.x
    this.cy=h*.5+5+this.pan.y
    if (dpr!==this.renderer.getPixelRatio()) this.renderer.setPixelRatio(dpr)
    if(this.renderer.domElement.width!==Math.floor(w*dpr)||this.renderer.domElement.height!==Math.floor(h*dpr))this.renderer.setSize(w,h,false)
    const cam=this.camera
    const dx=Math.cos(this.elv)
    cam.position.set(Math.sin(this.az)*dx,Math.cos(this.az)*dx,Math.sin(this.elv)).multiplyScalar(480).add(center)
    cam.left=-this.cx/this.scale;cam.right=(w-this.cx)/this.scale
    cam.top=this.cy/this.scale;cam.bottom=(this.cy-h)/this.scale
    cam.lookAt(center)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const primary=this.path.length?[...new Set([...this.path,...this.ids])]:this.ids
    const selected=this.focus?[this.focus,...primary.filter(id=>id!==this.focus)]:primary
    const sign=cam.position.x>1?1:-1
    this.markers=selected.map(id=>{
      const a=point(id,sign)
      return {id,a,...this.screen(a),name:regions[id].name,en:regions[id].en}
    })
    this.track=this.path.map(id=>this.markers.find(m=>m.id===id)).filter(Boolean)
    const u=this.shared
    u.styleId.value=this.style
    u.cutAxis.value.set(0,0,0).setComponent(this.settings.axis,1)
    u.cut.value=this.settings.cut
    u.opacity.value=this.settings.opacity
    let mask=0
    if(this.settings.auto){
      for(const m of this.markers){
        if(mask>=14)break
        u.masks.value[mask++].copy(m.a).applyMatrix4(cam.matrixWorldInverse)
      }
      for(let i=1;i<this.track.length&&mask<14;i++){
        const a=this.track[i-1].a,b=this.track[i].a
        u.masks.value[mask++].lerpVectors(a,b,.5).applyMatrix4(cam.matrixWorldInverse)
      }
    }
    u.nMask.value=mask
    const showDeep=this.style===3||this.settings.opacity<.9||this.ids.some(id=>regions[id].deep||regions[id].medial)
    for(const {p,parts} of this.meshes)parts.forEach((m,i)=>m.visible=(!p.deep||showDeep)&&(i===4?!p.deep&&this.style!==3&&this.ids.length>0&&this.settings.auto:i<2||this.style===3))
    this.renderer.render(this.scene,this.camera)
  }
  screen(a){
    const p=a.clone().project(this.camera)
    return {x:(1+p.x)*this.w*.5,y:(1-p.y)*this.h*.5}
  }
  render(){
    const w=this.el.clientWidth,h=this.el.clientHeight
    if(!w||!h)return
    const dpr=Math.min(2,window.devicePixelRatio||1)
    for(const canvas of [this.overlay,this.ground]){
      if(canvas.width!==Math.floor(w*dpr))canvas.width=Math.floor(w*dpr)
      if(canvas.height!==Math.floor(h*dpr))canvas.height=Math.floor(h*dpr)
      const ctx=canvas.getContext('2d')
      ctx.setTransform(dpr,0,0,dpr,0,0)
      ctx.clearRect(0,0,w,h)
    }
    this.arrange(w,h,dpr)
    drawGround(this.ground.getContext('2d'),this)
    this.draw()
    this.cb.render(this)
  }
  draw(){
    const c=this.overlay.getContext('2d')
    c.clearRect(0,0,this.w,this.h)
    this.hits=drawOverlay(c,this,this.settings.labels,false,false)
    if(this.settings.compass)this.hits.unshift(...drawDirections(c,this))
    drawAxes(c,this)
  }
  hit(x,y){ return this.hits.find(v=>x>=v.x&&x<=v.x+v.w&&y>=v.y&&y<=v.y+v.h) }
  inspect(x,y){
    const hit=this.hit(x,y)
    if(hit?.edge)return {edge:hit.edge,name:hit.edge.replace('>',' → ')+' · 连线证据',text:hit.text}
    if(hit?.view)return {view:hit.view,name:'切换到'+views[hit.view][0]}
    if(hit?.label)return {...hit,name:regions[hit.id].name,hint:`拖动调整位置 · 双击或按住 ${altKeyName} 点击复位`}
    if(hit)return {id:hit.id,name:regions[hit.id].name}
    const ray=new T.Raycaster()
    ray.setFromCamera(new T.Vector2(2*x/this.w-1,1-2*y/this.h),this.camera)
    const hits=[]
    for(const m of this.meshes){
      if(!m.parts[0].visible)continue
      const inter=ray.intersectObject(m.parts[0],false)
      const r=inter.find(r=>this.style!==3||r.point.getComponent(this.settings.axis)<=this.settings.cut)
      if(r)hits.push({r,m})
    }
    if(!hits.length)return null
    const {r,m}=hits.sort((a,b)=>a.r.distance-b.r.distance)[0]
    const code=m.labels?.[r.face.a]
    return {name:window.atlasIndex.labels?.[code]||m.p.name,side:r.point.x<0?'左':'右',part:m.p.id,point:r.point.toArray()}
  }
  bind(){
    const el=this.el
    let drag=null,hover=0,pendingClick=null
    const coords=e=>{
      const rect=el.getBoundingClientRect()
      return [e.clientX-rect.left,e.clientY-rect.top]
    }
    el.oncontextmenu=e=>e.preventDefault()
    el.onpointerdown=e=>{
      if(e.button===1||drag)return
      this.stopMovement()
      const hit=this.hit(...coords(e))
      drag={x:e.clientX,y:e.clientY,a:this.az,b:this.elv,pan:{...this.pan},move:e.shiftKey||e.button===2,changed:false}
      if(hit?.label&&e.button===0){
        drag.label=hit
        drag.start=this.labelPositions
        drag.reset=e.altKey||pendingClick?.id===hit.id
        const pinned=this.hits.filter(b=>b.label&&b.id!==hit.id&&this.labelPositions[b.id])
        drag.obstacles=[...this.labelPlan.obstacles,...pinned]
      }
      clearTimeout(pendingClick?.timer)
      pendingClick=null
      el.setPointerCapture(e.pointerId)
      clearTimeout(hover)
      this.cb.tooltip()
    }
    el.onpointermove=e=>{
      if(drag){
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y
        if(!drag.changed&&Math.hypot(dx,dy)<3)return
        drag.changed=true
        if(drag.label){
          const b=drag.label
          const point={x:b.x+b.w/2+dx,y:b.y+b.h/2+dy}
          const box=fitLabel(b,point,this.w,this.h,drag.obstacles)
          this.draggedLabel=b.id
          this.labelPositions={...drag.start,[b.id]:{x:(box.x+b.w/2)/this.w,y:(box.y+b.h/2)/this.h}}
          el.style.cursor='grabbing'
          this.draw()
          return
        }
        if(drag.move){
          this.pan.x=clamp(drag.pan.x+dx,-this.w*.43,this.w*.43)
          this.pan.y=clamp(drag.pan.y+dy,-this.h*.42,this.h*.42)
        }else{
          this.az=drag.a+dx*.009
          this.elv=clamp(drag.b+dy*.009,-1.5707,1.5707)
          this.view='manual'
        }
        el.style.cursor='grabbing'
        this.invalidate()
      } else {
        const [x,y]=coords(e)
        clearTimeout(hover)
        this.cb.tooltip()
        const hit=this.hit(x,y)
        el.style.cursor=hit?.label?'move':hit?'pointer':'grab'
        hover=setTimeout(()=>this.cb.tooltip(this.inspect(x,y),x,y),320)
      }
    }
    el.onpointerup=e=>{
      el.style.cursor='grab'
      if(drag?.label){
        const {id}=drag.label
        this.draggedLabel=null
        if(drag.changed||drag.reset){
          if(!drag.changed){
            this.labelPositions={...this.labelPositions}
            delete this.labelPositions[id]
          }
          this.draw()
          this.cb.layout?.(this.labelPositions)
        }else{
          const info=this.inspect(...coords(e))
          // Only a manual placement needs a short double-click window.
          if(info?.id===id&&this.labelPositions[id]){
            const positions=this.labelPositions
            pendingClick={id,timer:setTimeout(()=>{
              pendingClick=null
              if(this.labelPositions===positions&&this.ids.includes(id))this.cb.select(info)
            },310)}
          }else if(info?.id===id)this.cb.select(info)
        }
      }else if(drag&&!drag.changed&&e.button===0){
        const info=this.inspect(...coords(e))
        if(info?.view)this.move(info.view,true)
        else if(info)this.cb.select(info)
      }
      drag=null
    }
    el.onpointercancel=()=>{
      if(drag?.label){
        this.draggedLabel=null
        this.labelPositions=drag.start
        this.draw()
      }
      drag=null
      el.style.cursor='grab'
    }
    el.onpointerleave=()=>{clearTimeout(hover);this.cb.tooltip()}
    el.addEventListener('wheel',e=>{
      e.preventDefault()
      clearTimeout(hover);this.cb.tooltip()
      this.magnify(Math.exp(-e.deltaY*(e.ctrlKey?.012:.002)))
    },{passive:false})
    const gesture=e=>{e.preventDefault();this.zoom=clamp(this.beginZoom*e.scale,.45,3.25);this.invalidate()}
    el.addEventListener('gesturestart',e=>{e.preventDefault();this.beginZoom=this.zoom})
    el.addEventListener('gesturechange',gesture)
  }
  magnify(factor){
    this.stopMovement()
    this.zoom=clamp(this.zoom*factor,.45,3.25)
    this.invalidate()
  }
  stopMovement(){cancelAnimationFrame(this.movement)}
  move(view,reset=false){
    this.stopMovement()
    this.view=view
    const [,a,b]=views[view]
    const start=performance.now(),az=this.az,el=this.elv,zoom=this.zoom,pan=this.pan
    const da=Math.atan2(Math.sin(a-az),Math.cos(a-az))
    const step=t=>{
      const p=matchMedia('(prefers-reduced-motion: reduce)').matches?1:clamp((t-start)/380,0,1)
      const eased=1-(1-p)**3
      this.az=az+da*eased;this.elv=el+(b-el)*eased
      if(reset){
        this.zoom=zoom+(1-zoom)*eased
        this.pan={x:pan.x*(1-eased),y:pan.y*(1-eased)}
      }
      this.invalidate()
      if(p<1)this.movement=requestAnimationFrame(step)
    }
    step(start)
  }
  play(){
    if(this.playing){this.stop();return}
    if(!this.path.length)return
    this.playing=true
    const start=performance.now()
    let last=-1
    const tick=t=>{
      if(!this.playing)return
      this.progress=Math.max(0,(t-start)/1450)
      const i=Math.floor(this.progress)
      if(i>=this.path.length){this.stop();return}
      if(i!==last)this.cb.play(i)
      last=i;this.draw()
      this.animation=requestAnimationFrame(tick)
    }
    this.animation=requestAnimationFrame(tick)
  }
  stop(){
    this.playing=false;this.progress=null
    cancelAnimationFrame(this.animation)
    this.cb.play(-1);this.draw()
  }
  exportImage(width,bg,labels,compass=false,language=this.settings.language,labelLanguage=this.settings.labelLanguage){
    const w=this.el.clientWidth,h=this.el.clientHeight
    const canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=Math.round(width*h/w)
    const c=canvas.getContext('2d')
    try{
      this.arrange(w,h,width/w)
      c.scale(width/w,width/w)
      if(bg!=='transparent'){
        c.fillStyle=bg==='light'?'#fafaf9':'#17191b'
        c.fillRect(0,0,w,h)
      }
      drawGround(c,this,compass,bg)
      c.drawImage(this.renderer.domElement,0,0,w,h)
      drawOverlay(c,this,labels,true,bg==='light',labelLanguage)
      if(compass)drawDirections(c,this,language,bg!=='dark')
    }finally{ this.render() }
    return canvas
  }
}

