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
  const exercise=exercises.find(e=>e.id===selected) ?? exercises[0]
  const release=()=>{
    generation.current+=1
    stream.current?.getTracks().forEach(t=>t.stop());stream.current=null
    if(fileUrl.current) URL.revokeObjectURL(fileUrl.current)
    fileUrl.current=null
  }
  useEffect(()=>()=>{generation.current+=1;stream.current?.getTracks().forEach(t=>t.stop());if(fileUrl.current)URL.revokeObjectURL(fileUrl.current)},[])
  async function start(file) {
    release();setMode('');setData(blank);setStatus('');setSaved(false);setStarting(true)
    const token=generation.current
    try {
      const response=await fetch('./api/health')
      if(!response.ok || (await response.json()).status!=='ok') throw new Error('Start the Python pose service to use Form Lab.')
      if (token!==generation.current) return
      if(file) fileUrl.current=URL.createObjectURL(file)
      else{
        if(!navigator.mediaDevices?.getUserMedia) throw new Error('The camera needs HTTPS or localhost.')
        const live=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480}},audio:false})
        if(token!==generation.current){live.getTracks().forEach(t=>t.stop());return}
        stream.current=live
      }
      setMode(file?'Video':'Camera')
    } catch(error) {
      if(token===generation.current) setStatus(error.name==='NotAllowedError'?'Camera permission was denied. You can use a video file instead.':error instanceof SyntaxError?'Start the Python pose service to use Form Lab.':error.message)
    } finally { if(token===generation.current)setStarting(false) }
  }
  useEffect(()=>{
    if(!mode) return
    const player=video.current, input=document.createElement('canvas'), ctx=input.getContext('2d')
    const abort=new AbortController(), track=createRepTracker(exercise)
    let timer, lastTime=-1, filtered=null, previousCue='', cueSince=0, lastVoice=-Infinity
    if(stream.current) player.srcObject=stream.current
    else player.src=fileUrl.current
    player.play().catch(()=>{ if(!abort.signal.aborted)setStatus('Press play to start analyzing your video.') })
    const run=async()=>{
      const started=performance.now()
      try{
        if(player.paused || player.readyState<2 || player.currentTime===lastTime) return
        const now=performance.now()
        if(lastTime>=0 && (player.currentTime<lastTime || player.currentTime-lastTime>.65)) {track(null,now+500);filtered=null}
        lastTime=player.currentTime
        const scale=Math.min(1,640/Math.max(player.videoWidth,player.videoHeight))
        input.width=Math.round(player.videoWidth*scale);input.height=Math.round(player.videoHeight*scale)
        ctx.drawImage(player,0,0,input.width,input.height)
        const image=await new Promise(resolve=>input.toBlob(resolve,'image/jpeg',.72))
        if (!image || abort.signal.aborted) return
        const response=await fetch('./api/pose',{method:'POST',signal:abort.signal,headers:{'Content-Type':'image/jpeg'},body:image})
        if(abort.signal.aborted || response.status===429) return
        if(!response.ok)throw new Error('Pose analysis is temporarily unavailable.')
        const pose=await response.json()
        if(abort.signal.aborted) return
        overlay(canvas.current,pose.image,input.width,input.height)
        const left=angle(pose.world,11,13,15),right=angle(pose.world,12,14,16)
        const body=[angle(pose.world,11,23,27),angle(pose.world,12,24,28)].filter(a=>a!==null)
        const arms=(exercise.id==='pushup' ? [left,right].filter(a=>a!==null) : left!==null && right!==null ? [left,right] : [])
        const observed=arms.length && (!exercise.fullBody || body.length) ? arms.reduce((a,b)=>a+b,0)/arms.length : null
        filtered=observed===null ? null : filtered===null ? observed : .65*observed+.35*filtered
        const stats=track(filtered,now)
        let cue=filtered===null?'Reframe the camera so the working joints are visible.':''
        if(filtered!==null && exercise.id==='pushup' && Math.max(...body)<155) cue='Keep your hips in line with your shoulders and ankles.'
        if(filtered!==null && left!==null && right!==null && Math.abs(left-right)>26 && exercise.id!=='pushup') cue='Try moving both arms together.'
        if(cue!==previousCue){previousCue=cue;cueSince=now}
        const reliableCue=now-cueSince>=450?cue:''
        if(voice && reliableCue && filtered!==null && now-lastVoice>5500 && 'speechSynthesis' in window){
          speechSynthesis.speak(new SpeechSynthesisUtterance(reliableCue));lastVoice=now
        }
        setData({...stats,angle:filtered===null?null:Math.round(filtered),cue:reliableCue})
      }catch(error){if(error.name!=='AbortError')setStatus(error.message)}
      finally{ if(!abort.signal.aborted)timer=setTimeout(run,Math.max(0,105-(performance.now()-started))) }
    }
    timer=setTimeout(run,0)
    return()=>{abort.abort();clearTimeout(timer);if('speechSynthesis' in window)speechSynthesis.cancel()}
  },[mode,exercise,voice])
  const stop=()=>{release();setMode('');setStarting(false)}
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
        <label className="voice"><input type="checkbox" checked={voice} disabled={Boolean(mode)} onChange={e=>setVoice(e.target.checked)}/> Voice cues</label>
      </div>{status&&<p className="notice" role="status">{status}</p>}</div>
      <aside className="lab-panel">
        <label>Exercise<select value={selected} disabled={Boolean(mode)||starting} onChange={e=>{onSelect(e.target.value);setData(blank);setSaved(false)}}>{exercises.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <div className="lab-metrics"><div><span>Reps</span><strong>{data.reps}</strong></div><div><span>Elbow</span><strong>{data.angle==null?'—':data.angle+'°'}</strong></div><div><span>Last range</span><strong>{data.range==null?'—':data.range+'°'}</strong></div></div>
        <h2>{data.phase}</h2><p>{data.cue || exercise.tip}</p>
        <p className="detail">Use one continuous clip of the selected exercise. Frames are sent to the pose service while analysis runs.</p>
        <button className="secondary" disabled={journal.busy||!journal.ready||Boolean(mode)||Boolean(journal.user&&(!data.reps||saved))} onClick={async()=>{if(!journal.user){journal.show();return}if(await onSave({exercise:selected,reps:data.reps,source:'Form Lab'}))setSaved(true)}}>{!journal.user?'Sign in to save sets':journal.busy?'Saving…':saved?'Saved to journal':'Save set to journal'}</button>
      </aside>
    </div>
  </section>
}
