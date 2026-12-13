// A curl starts and finishes with the same arm extended. Never average two arms.
function arm(){
  let phase=0, last=-Infinity, value=null, start=0, peak=0, low, high, previous=null
  return (raw,time)=>{
    if(time-last>650 || time<=last){
      phase=0;value=null;previous=null
    }
    if(raw==null||!Number.isFinite(raw))return null
    const alpha=1-Math.exp(-(time-last)/60)
    value=value==null?raw:value+alpha*(raw-value)
    last=time
    const extended=value>=138
    const flexed=value<=100
    let event=null
    if(phase===0){
      if(extended&&previous>=135){phase=1;high=value;low=value;start=time}
    }else{
      high=Math.max(high,value);low=Math.min(low,value)
      if(phase===1){
        if(extended){start=time;low=value}
        if(flexed&&previous<=109&&high-low>=48){phase=2;peak=time}
      }else if(extended&&previous>=131){
        if(time-start>=350&&time-peak>=100){
          event={peak,range:Math.round(high-low)}
        }
        phase=1;high=value;low=value;start=time
      }
    }
    previous=value
    return {value,phase,event}
  }
}

export function curlTracker(){
  let arms=[arm(),arm()],reps=0,range=null,previous=null,active=0
  return (angles,time,reset=false)=>{
    if(reset){arms=[arm(),arm()];previous=null}
    const samples=arms.map((track,i)=>track(angles[i],time))
    for(const [i,s] of samples.entries()){
      if(!s?.event)continue
      // Pair near-simultaneous peaks, even if the arms lower at different speeds.
      if(previous&&previous.side!==i&&Math.abs(previous.peak-s.event.peak)<425){
        previous=null
      }else{
        previous={side:i,peak:s.event.peak}
        range=s.event.range;reps++;active=i
      }
    }
    const other=1-active
    if(samples[other]&&(!samples[active]||samples[other].phase>samples[active].phase||
      (samples[other].phase===samples[active].phase&&samples[other].value<samples[active].value-15)))active=other
    const current=samples[active]
    const phase=!current?'Tracking paused':!current.phase?'Start with your arm down':
      current.phase===2?'Lower to finish':current.value>=138?'Ready to curl':'Lifting'
    return {reps,range,phase,angle:current?Math.round(current.value):null,
      side:current?(active?'Right':'Left'):null,
      cue:!current?'Keep one shoulder, elbow and wrist in view.':!current.phase?'Show your arm extended before curling.':''}
  }
}
