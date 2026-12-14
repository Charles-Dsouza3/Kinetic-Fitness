import MuscleProfile from './MuscleProfile'
import {setup,supportTracker} from './support.js'
import {curlTracker} from './curl.js'
import {speech} from './voice.js'
import { useEffect, useRef, useState } from 'react'
import { Camera, ScanLine, Square, Upload } from 'lucide-react'
import { createRepTracker, exercises, skeleton } from './fitness.js'

function angle(points, a, b, c) {
  if ([a,b,c].some(i => !points[i] || points[i][3] < .62)) return null
  const u=points[a].slice(0,3).map((v,i)=>v-points[b][i])
  const w=points[c].slice(0,3).map((v,i)=>v-points[b][i])
  const denom=Math.hypot(...u)*Math.hypot(...w)
  return denom < .00001 ? null : Math.acos(Math.max(-1,Math.min(1,u.reduce((s,v,i)=>s+v*w[i],0)/denom)))*180/Math.PI
}

function overlay(canvas, points, w, h) {
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  const joint=i=>points[i]?.[3] >= .6
  ctx.strokeStyle='#d6fb78';ctx.lineWidth=Math.max(2,w/210);ctx.lineCap='round'
  for (const [a,b] of skeleton) if(joint(a)&&joint(b)){
    ctx.beginPath();ctx.moveTo(points[a][0]*w,points[a][1]*h);ctx.lineTo(points[b][0]*w,points[b][1]*h);ctx.stroke()
  }
  ctx.fillStyle='#f5ffc9'
  for (const i of new Set(skeleton.flat())) if(joint(i)){
    ctx.beginPath();ctx.arc(points[i][0]*w,points[i][1]*h,Math.max(2,w/185),0,Math.PI*2);ctx.fill()
  }
}

const blank={ reps:0, range:null, phase:'Ready', angle:null, cue:'' }

export default function FormLab({ journal, selected, onSelect, onSave }) {
  const video=useRef(null), canvas=useRef(null), stream=useRef(null), fileUrl=useRef(null), generation=useRef(0)
  const [mode,setMode]=useState(''),[status,setStatus]=useState(''),[data,setData]=useState(blank)
  const [voice,setVoice]=useState(false),[saved,setSaved]=useState(false),[starting,setStarting]=useState(false)
  const [server,setServer]=useState(false)
  const voiceOn=useRef(false)
  const [voiceError,setVoiceError]=useState('')
  const [speaker]=useState(()=>speech(setVoiceError))
  const exercise=exercises.find(e=>e.id===selected) ?? exercises[0]
  const release=()=>{
    generation.current+=1
    stream.current?.getTracks().forEach(t=>t.stop());stream.current=null
    if(fileUrl.current) URL.revokeObjectURL(fileUrl.current)
    fileUrl.current=null
  }
  useEffect(()=>()=>{speaker.cancel();generation.current+=1;stream.current?.getTracks().forEach(t=>t.stop());if(fileUrl.current)URL.revokeObjectURL(fileUrl.current)},[speaker])
  async function start(file) {
    release();setMode('');setData(blank);setStatus('');setSaved(false);setStarting(true)
    const token=generation.current
    try {
      if(server){
        const response=await fetch('./api/health')
        if(!response.ok || (await response.json()).status!=='ok') throw new Error('Pose service unavailable. Try on-device tracking.')
      }
      if (token!==generation.current) return
      if(file) fileUrl.current=URL.createObjectURL(file)
      else{
        if(!navigator.mediaDevices?.getUserMedia) throw new Error('The camera needs HTTPS or localhost.')
        const live=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480}},audio:false})
        if(token!==generation.current){live.getTracks().forEach(t=>t.stop());return}
        stream.current=live
      }
      setStatus(server?'Connecting to server…':'Loading on-device tracking…')
      setMode(file?'Video':'Camera')
    } catch(error) {
      if(token===generation.current) setStatus(error.name==='NotAllowedError'?'Camera permission was denied. You can use a video file instead.':error instanceof SyntaxError?'Server unavailable. Try on-device tracking.':error.message)
    } finally { if(token===generation.current)setStarting(false) }
  }
  useEffect(()=>{
    if(!mode)return
    const player=video.current,input=document.createElement('canvas')
    const ctx=input.getContext('2d',{willReadFrequently:Boolean(setup[exercise.id])})
    const abort=new AbortController(),track=createRepTracker(exercise),curl=curlTracker()
    const worker=server?null:new Worker(new URL('./pose.worker.js',import.meta.url),{type:'module'})
    const support=setup[exercise.id]?supportTracker(exercise.id):null
    let timer,lastTime=-1,filtered=null,previousCue='',cueSince=0,lastVoice=-Infinity,count=0
    let stamp=0,reset=false,now=0
    const schedule=(ms=55)=>{if(!abort.signal.aborted)timer=setTimeout(run,ms)}
    const fail=error=>{
      if(error)console.warn('On-device tracking:',error.message||String(error))
      if(abort.signal.aborted)return
      clearTimeout(timer)
      setStatus('On-device tracking unavailable. Stop analysis and choose Server to retry.')
    }
    const analyze=pose=>{
      if(abort.signal.aborted)return
      overlay(canvas.current,pose.image,input.width,input.height)
      const left=angle(pose.world,11,13,15),right=angle(pose.world,12,14,16)
      let stats
      if(exercise.id==='biceps_curl'){
        stats=curl([left,right],now,reset)
      }else if(support){
        stats=support(pose.image,[left,right],ctx,now,reset)
      }else{
        const observed=left!==null&&right!==null?(left+right)/2:null
        if(reset){track(null,now+1000);filtered=null}
        filtered=observed===null?null:filtered===null?observed:.65*observed+.35*filtered
        stats={...track(filtered,now),angle:filtered===null?null:Math.round(filtered),cue:''}
        if(filtered===null)stats.cue='Reframe the camera so the working joints are visible.'
        else if(Math.abs(left-right)>26)stats.cue='Try moving both arms together.'
      }
      reset=false
      if(stats.cue!==previousCue){previousCue=stats.cue;cueSince=now}
      const cue=(support||now-cueSince>=750)?stats.cue:''
      const t=performance.now()
      if(voiceOn.current&&stats.reps>count){
        speaker.say(String(stats.reps),true);lastVoice=t
      }else if(voiceOn.current&&cue&&now-cueSince>=750&&t-lastVoice>(support?14500:6500)){
        speaker.say(cue);lastVoice=t
      }
      count=stats.reps
      setStatus('')
      setData({...stats,cue})
    }
    const seek=()=>{reset=true}
    player.addEventListener('seeking',seek)
    const run=async()=>{
      if(abort.signal.aborted)return
      if(player.error||(player.readyState>=2&&(!player.videoWidth||!player.videoHeight))){
        setStatus(mode==='Video'?'No playable video track. Try an H.264 MP4 or WebM file.':'No camera image. Stop and reconnect the camera.')
        return
      }
      if(player.paused||player.readyState<2||player.currentTime===lastTime){schedule();return}
      now=player.currentTime*1000
      reset ||= lastTime>=0&&(player.currentTime<lastTime||player.currentTime-lastTime>.9)
      lastTime=player.currentTime
      const scale=Math.min(1,640/Math.max(player.videoWidth,player.videoHeight))
      input.width=Math.round(player.videoWidth*scale);input.height=Math.round(player.videoHeight*scale)
      try{
        ctx.drawImage(player,0,0,input.width,input.height)
        if(worker){
          const frame=await createImageBitmap(input)
          if(abort.signal.aborted){frame.close();return}
          stamp=Math.max(stamp+1,Math.round(performance.now()))
          worker.postMessage({frame,time:stamp},[frame])
          timer=setTimeout(fail,8000)
          return
        }
        const image=await new Promise(resolve=>input.toBlob(resolve,'image/jpeg',.75))
        const response=await fetch('./api/pose',{method:'POST',signal:abort.signal,headers:{'Content-Type':'image/jpeg'},body:image})
        if(!response.ok)throw new Error()
        analyze(await response.json())
      }catch(error){
        if(worker){fail(error);return}
        if(!abort.signal.aborted)setStatus('Server tracking interrupted. Retrying…')
      }
      schedule(25)
    }
    const play=()=>{
      if(support&&voiceOn.current){
        speaker.say(setup[exercise.id],true)
        lastVoice=performance.now()
      }
      if(stream.current)player.srcObject=stream.current
      else player.src=fileUrl.current
      player.play().catch(()=>{if(!abort.signal.aborted)setStatus('Press play to start analyzing your video.')})
      schedule(0)
    }
    if(worker){
      worker.onmessage=({data:pose})=>{
        clearTimeout(timer)
        if(pose.error){fail(pose.error);return}
        if(pose.ready){play();return}
        analyze(pose)
        schedule(32)
      }
      worker.onerror=fail
      timer=setTimeout(fail,45000)
      worker.postMessage({})
    }else play()
    return()=>{player.removeEventListener('seeking',seek);abort.abort();clearTimeout(timer);worker?.terminate();speaker.cancel()}
  },[mode,exercise,server,speaker])
  const stop=()=>{release();setStatus('');setMode('');setStarting(false)}
  return <section className="tool-page">
    <div className="page-heading"><div><h1>Form Lab</h1><p>Analyze a set live or from a recorded clip.</p></div></div>
    
    <div className="lab-layout">
      <div className="lab-stage">{mode?<div className="feed">
        <video ref={video} muted playsInline controls={mode==='Video'} aria-label={mode==='Video'?'Selected workout video':'Camera preview'} /><canvas ref={canvas} aria-hidden="true"/>
      </div>:<div className="feed-empty"><span className="viewfinder"><ScanLine size={34} strokeWidth={1.35} aria-hidden="true" /></span><h2>Set up your shot</h2><p>{exercise.view}</p></div>}
      <div className="lab-buttons">
        {mode?<button className="secondary" onClick={stop}><Square size={15} aria-hidden="true" /> Stop analysis</button>:<>
          <button className="primary" disabled={starting} onClick={()=>start(null)}><Camera size={17} aria-hidden='true' />{starting?'Connecting…':'Start camera'}</button>
          <label className="secondary file-button"><Upload size={17} aria-hidden="true" /> Choose video<input type="file" accept="video/*" disabled={starting} onChange={e=>{const file=e.target.files[0];e.target.value='';if(file)start(file)}} /></label></>}
        <label className="voice"><input type="checkbox" checked={voice} onChange={e=>{voiceOn.current=e.target.checked;setVoice(e.target.checked);setVoiceError('');if(e.target.checked)speaker.say('Voice cues on.',true);else speaker.cancel()}}/> Voice cues</label>
        <button className="text-button" onClick={()=>speaker.say('Voice test. One, two, three.',true)}>Test voice</button>
      </div>{voiceError&&<p className="notice" role="alert">{voiceError}</p>}{status&&<p className="notice" role="status">{status}</p>}</div>
      <aside className="lab-panel">
        <label>Exercise<select value={selected} disabled={Boolean(mode)||starting} onChange={e=>{onSelect(e.target.value);setData(blank);setSaved(false)}}>{exercises.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label style={{marginTop:12}}>Tracking<select value={server?'server':'local'} disabled={Boolean(mode)||starting} onChange={e=>setServer(e.target.value==='server')}><option value="local">On device</option><option value="server">Server</option></select></label>
        <div className="lab-metrics"><div><span>Reps</span><strong>{data.reps}</strong></div><div><span>{data.side?data.side+' arm':'Elbow'}</span><strong>{data.angle==null?'—':data.angle+'°'}</strong></div><div><span>Last range</span><strong>{data.range==null?'—':data.range+'°'}</strong></div></div>
        <h2>{data.phase}</h2><p role="status">{data.cue || (!mode&&setup[exercise.id]) || exercise.tip}</p>
        <p className="detail">{setup[exercise.id]&&'Keep the camera still and level. Hold the start briefly before each set. '}{exercise.id==='biceps_curl'&&'Keep one arm in frame. Start down, curl up, then lower. Alternating arms count separately. '}{server?'Frames are sent to the pose service.':'Frames stay on this device.'}</p>
        <button className="secondary" disabled={journal.busy||!journal.ready||Boolean(mode)||Boolean(journal.user&&(!data.reps||saved))} onClick={async()=>{if(!journal.user){journal.show();return}if(await onSave({exercise:selected,reps:data.reps,source:'Form Lab'}))setSaved(true)}}>{!journal.user?'Sign in to save sets':journal.busy?'Saving…':saved?'Saved to journal':'Save set to journal'}</button>
        <MuscleProfile id={exercise.id} compact/>
      </aside>
    </div>
  </section>
}
