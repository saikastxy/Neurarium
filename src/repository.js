import {emptyStore,validateStore} from './library.js'
import {handlers} from './desktop.js'

const storageKey='neuroscope.custom.v1'
const bridge=handlers?.library
export const isShared=()=>!!bridge

async function read(){
  if(bridge)return validateStore(await bridge.postMessage({action:'read'}))
  if(handlers?.saveImage)throw Error('当前版本缺少本机资料库接口，请重新打开应用')
  const raw=localStorage.getItem(storageKey)
  return raw===null?emptyStore():validateStore(JSON.parse(raw))
}
async function commit(draft){
  const data=validateStore(draft)
  if(bridge)return validateStore(await bridge.postMessage({action:'commit',data}))
  const write=()=>{
    const raw=localStorage.getItem(storageKey)
    const revision=raw===null?0:validateStore(JSON.parse(raw)).revision
    if(data.revision!==revision)throw Error('CONFLICT')
    data.revision++
    localStorage.setItem(storageKey,JSON.stringify(data))
    return data
  }
  return navigator.locks?navigator.locks.request(storageKey,write):write()
}
export function repository({change,error}){
  let snapshot=emptyStore(),pending=Promise.resolve(),warned=false,refreshing=false
  function update(data,origin){
    if(data.revision<snapshot.revision)throw Error('资料库版本发生回退，请重新打开应用核对数据')
    const old=snapshot
    snapshot=data
    warned=false
    if(data.revision!==old.revision)change(data,old,origin)
    return data
  }
  function serial(task){
    const p=pending.then(task)
    pending=p.catch(()=>{})
    return p
  }
  async function refresh(){
    if(refreshing)return pending
    refreshing=true
    try{await serial(async()=>update(await read(),'external'))}
    catch(e){if(!warned)error('无法同步情境库，已保留当前内容。'+e.message);warned=true}
    finally{refreshing=false}
  }
  function mutate(operation){
    return serial(async()=>{
      for(let attempt=0;attempt<3;attempt++){
        const draft=await read()
        if(draft.revision<snapshot.revision)throw Error('资料库版本发生回退，请重新打开应用核对数据')
        if(draft.revision!==snapshot.revision)update(structuredClone(draft),'external')
        operation(draft)
        try{return update(await commit(draft),'local')}
        catch(e){
          if(!String(e).includes('CONFLICT'))throw e
          if(attempt===2)throw Error('资料库正在被修改，稍后可重试。')
        }
      }
    })
  }
  function start(){
    refresh()
    window.addEventListener('focus',refresh)
    if(isShared())setInterval(()=>{if(!document.hidden)refresh()},2500)
    else window.addEventListener('storage',e=>{if(e.key===storageKey)refresh()})
  }
  return {start,refresh,mutate,get data(){return snapshot}}
}

