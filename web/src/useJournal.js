import { useCallback, useEffect, useRef, useState } from 'react'
import { readStore } from './fitness'

const legacyKey = 'kinetic-journal-v1'
const empty = {user:null,records:[]}

async function request(path='', body, account='') {
  const response=await fetch('/api/journal'+path,{
    method:body?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(30000),
    headers:{'Content-Type':'application/json','X-Kinetic':'journal','X-Account':account},
    body:body?JSON.stringify(body):undefined
  })
  const data=await response.json()
  if(!response.ok) throw Object.assign(new Error(data.detail),{status:response.status})
  return data
}

export function useJournal(){
  const [data,setData]=useState(empty)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [ready,setReady]=useState(false)
  const [open,setOpen]=useState(false)
  const [code,setCode]=useState('')
  const [legacy,setLegacy]=useState(()=>readStore(legacyKey,[])?.length||0)
  const lock=useRef(false)
  const retry=useRef(null)
  const channel=useRef(null)
  const refresh=useCallback(async()=>{
    if(lock.current)return
    lock.current=true
    try {
      const next=await request()
      setData(next)
      setError('')
    } catch(e) {
      setData(empty)
      setError(e.status===401?'Your session expired. Sign in again.':'Journal unavailable. Retry to load your history.')
    } finally {setReady(true);lock.current=false}
  },[])
  useEffect(()=>{
    const sync=new BroadcastChannel('kinetic-session')
    channel.current=sync
    sync.onmessage=()=>{setCode('');setOpen(false);refresh()}
    const focus=()=>{if(!document.hidden)refresh()}
    const timer=setTimeout(refresh,0)
    document.addEventListener('visibilitychange',focus)
    return ()=>{sync.close();clearTimeout(timer);document.removeEventListener('visibilitychange',focus)}
  },[refresh])
  async function run(fn){
    if(lock.current){setError('Journal is syncing. Try again in a moment.');return false}
    setBusy(true);lock.current=true;setError('')
    try{
      await fn()
      channel.current?.postMessage('refresh')
      return true
    }catch(e){
      if(e.status===401&&!open)setData(empty)
      setError(e.status?e.message:'Could not confirm the update. Check your connection and retry.')
      return false
    }finally{setBusy(false);lock.current=false}
  }
  function authenticate(mode,body){
    return run(async()=>{
      const {recovery,...next}=await request('/account/'+mode,body)
      setData(next)
      setCode(recovery||'')
      setOpen(Boolean(recovery))
    })
  }
  function logout(){
    return run(async()=>{
      await request('/logout',{})
      setData(empty);setCode('');setOpen(false);retry.current=null
    })
  }
  function save(record){
    if(!data.user){setOpen(true);return false}
    return run(async()=>{
      const key=JSON.stringify([data.user.id,record])
      if(retry.current?.key!==key) retry.current={key,row:{id:crypto.randomUUID(),at:new Date().toISOString(),...record}}
      setData(await request('',[retry.current.row],data.user.id))
      retry.current=null
    })
  }
  function migrate(){
    return run(async()=>{
      const snapshot=localStorage.getItem(legacyKey)
      const rows=JSON.parse(snapshot)
      if(!Array.isArray(rows)||!rows.length){setLegacy(0);return}
      for(let i=0;i<rows.length;i+=500){
        setData(await request('',rows.slice(i,i+500),data.user.id))
      }
      if(localStorage.getItem(legacyKey)===snapshot){
        localStorage.removeItem(legacyKey)
        setLegacy(0)
      } else setLegacy(readStore(legacyKey,[]).length)
    })
  }
  return {...data,busy,error,ready,refresh,open,code,legacy,save,authenticate,logout,migrate,
    clearError:()=>setError(''),show:()=>{setError('');setOpen(true)},close:()=>{setCode('');setOpen(false);setError('')}}
}
