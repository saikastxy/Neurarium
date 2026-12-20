import test from 'node:test'
import assert from 'node:assert/strict'
import { fitLabel, layoutLabels, measureLabel } from '../src/label-layout.js'
import { regions } from '../src/knowledge.js'

const ids=['V1','V3A','aIPS','PMv','M1','M1face','preSMA','dACC','S1','dlPFC','aIns','pIns']
const measure=s=>Array.from(s).reduce((w,ch)=>w+(ch.charCodeAt(0)>128?12:6),0)
const overlaps=(a,b)=>a.x+a.w>b.x&&a.x<b.x+b.w&&a.y+a.h>b.y&&a.y<b.y+b.h
function cards(w,h,language){
  return ids.map((id,i)=>measureLabel({
    id,...regions[id],x:w*(.5+Math.cos(i)*.15),y:h*(.45+.17*Math.sin(i))
  },language,w,h,i===0,measure,ids.length))
}

test('label languages preserve complete words, note space and abbreviation-only mode',()=>{
  const item={id:'aIns',...regions.aIns}
  for(const lang of ['zh','en','both','abbr']){
    const box=measureLabel(item,lang,690,460,true,measure)
    assert(box.note)
    const text=box.rows.map(r=>r.text).join(' ').replaceAll(' ','')
    assert.equal(text.includes(item.name),lang==='zh'||lang==='both')
    assert.equal(text.includes(item.en.replaceAll(' ','')),lang==='en'||lang==='both')
    if(lang==='abbr')assert.equal(box.rows.length,0)
    for(const row of box.rows)assert(row.indent+measure(row.text)+2*box.pad+12<=box.w)
  }
})

test('12 automatic labels avoid one another and toolbars at desktop and compact sizes',()=>{
  for(const [w,h] of [[1051,650],[682,461],[930,550]]){
    const obstacles=[{x:0,y:0,w,h:61},{x:0,y:h/2-106,w:70,h:212},{x:0,y:h-74,w,h:74}]
    for(const lang of ['zh','en','both','abbr']){
      const list=cards(w,h,lang)
      const layout=layoutLabels([...list,list[0]],{w,h,obstacles})
      assert.equal(layout.length,12)
      for (const [i,b] of layout.entries()){
        assert(b.x>=0&&b.y>=0&&b.x+b.w<=w&&b.y+b.h<=h)
        assert(![...layout.slice(0,i),...obstacles].some(q=>overlaps(b,q)))
      }
    }
  }
})

test('dragged labels retain normalized centers, while clearing reapplies the original layout',()=>{
  for(const [w,h] of [[1051,650],[850,520]]){
    const list=cards(w,h,'both').slice(0,7)
    const before=layoutLabels(list,{w,h})
    const positions={V1:{x:.57,y:.22}}
    const after=layoutLabels(list,{w,h,positions,dragging:'V1'})
    const b=after.at(-1)
    assert.equal(b.m.id,'V1')
    assert.equal(b.x+b.w/2,w*.57)
    assert.equal(b.y+b.h/2,h*.22)
    assert(!after.slice(0,-1).some(q=>overlaps(b,q)))
    assert.deepEqual(layoutLabels(list,{w,h,positions:{}}),before)
  }
})

test('dragging outside the canvas or over a control keeps the whole box reachable',()=>{
  const obstacles=[{x:0,y:0,w:230,h:64},{x:0,y:100,w:70,h:225}]
  for(const point of [{x:-500,y:-900},{x:22,y:174},{x:900,y:1020}]){
    const b=fitLabel({w:148,h:38},point,682,466,obstacles)
    assert(b.x>=5&&b.y>=5&&b.x+b.w<=677&&b.y+b.h<=461)
    assert(!obstacles.some(o=>overlaps(b,o)))
  }
})

test('manual labels do not mask each other after switching to a wider language',()=>{
  const items=cards(900,570,'both').slice(0,2)
  const positions={V1:{x:.5,y:.3},V3A:{x:.58,y:.3}}
  const boxes=layoutLabels(items,{w:900,h:570,positions})
  assert.equal(boxes.length,2)
  assert(!overlaps(boxes[0],boxes[1]))
  assert.deepEqual(positions.V3A,{x:.58,y:.3})
})
