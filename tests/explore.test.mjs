import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bearing,ringGeometry,directions} from '../src/orientation.js'
import {pathways} from '../src/knowledge.js'
import {find,recommend,tags} from '../src/search.js'

test('The near compass label and stated hemisphere agree in all four orthogonal views',()=>{
  for(const d of directions){
    const ring=ringGeometry({w:1050,h:620,az:d.angle,elv:0})
    const mark=ring.locate(d.angle)
    assert.equal(mark.x,ring.cx)
    assert.equal(mark.depth,1)
    assert(mark.y>ring.cy)
    assert(bearing(d.angle,0).includes(d.label))
    if(d.view==='left')assert(ring.locate(0).x<ring.cx)
    if(d.view==='right')assert(ring.locate(0).x>ring.cx)
  }
  assert.equal(bearing(-1.94,.34),'左半球 · 后上方')
  assert.equal(bearing(0,Math.PI/2,'en'),'Top view')
  assert.equal(bearing(0,-Math.PI/2),'正下方 · 仰视')
})
test('Ordinary events, names in English, and fine tags are searchable',()=>{
  assert.equal(find('伸手拿杯子').paths[0].id,'grasp')
  assert.equal(find('hippocampus').regions[0],'HPC')
  assert.equal(find('垂直概念').tags[0].id,'vertical')
  assert(find('数量').tags.length>1)
  assert.deepEqual(find('？'),{paths:[],tags:[],regions:[]})
})
test('Each complete scenario ranks first, and empty selections do not invent a path',()=>{
  assert.deepEqual(recommend(new Set()),[])
  for(const p of pathways){
    const top=recommend(new Set(p.tags))[0]
    assert.equal(top.p.id,p.id)
    assert(top.complete)
  }
  for(const t of tags)assert(recommend(new Set([t.id])).length)
})
