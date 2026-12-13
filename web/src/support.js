// Pixel coordinates use a fixed, upright camera. Distances are relative to
// projected torso length, not the video size. These are visual proxies for contact.
export const setup = {
  pullup:'Please hang from a pull-up bar before performing pull-ups. Show the bar, both hands and your feet.',
  pushup:'Place your palms on a stable surface. Show your hands, the surface and your toes from the side.'
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
const mean=values=>values.reduce((a,b)=>a+b,0)/values.length

// Look for an edge of consistent polarity running between the hands.
// Ignore both ends because fingers usually hide the bar there.
export function barVisible(ctx,a,b,size){
  const dx=b.x-a.x
  if(Math.abs(dx)<.38*size||Math.abs(a.y-b.y)>Math.abs(dx)*.29)return false
  const {height}=ctx.canvas
  const top=Math.max(0,Math.floor(Math.min(a.y,b.y)-.21*size))
  const bottom=Math.min(height,Math.ceil(Math.max(a.y,b.y)+.21*size))
  const left=Math.floor(Math.min(a.x,b.x)),w=Math.ceil(Math.abs(dx))+2
  const pixels=ctx.getImageData(left,top,w,bottom-top).data
  const light=(x,y)=>{
    const i=4*((y-top)*w+x-left)
    return (pixels[i]+2*pixels[i+1]+pixels[i+2])/4
  }
  const delta=Math.max(2,Math.round(.022*size))
  for(const tilt of [0,-.08,.08,-.16,.16]){
    for(let offset=-Math.round(.14*size);offset<=.14*size;offset++){
      let bright=0,dark=0
      for(let i=0;i<32;i++){
        const t=.14+.72*i/31
        const x=Math.round(a.x+dx*t),y=Math.round((a.y+b.y)/2+offset+(t-.5)*dx*tilt)
        if(y-delta<top||y+delta>=bottom)continue
        const change=light(x,y+delta)-light(x,y-delta)
        if(change>18)bright++
        if(change< -18)dark++
      }
      if(Math.max(bright,dark)>=22)return true
    }
  }
  return false
}

// Sample a small patch immediately under the visible palm. Require actual
// image content there and reject changes in the supporting background.
function surface(ctx,hand,size){
  const r=Math.max(2,Math.round(size*.04))
  const x=Math.round(hand.x),y=Math.round(hand.y+.1*size)
  if(x<r||x+r>=ctx.canvas.width||y+r>=ctx.canvas.height)return null
  const rgba=ctx.getImageData(x-r,y-r,r*2,r*2).data
  const rgb=[0,0,0]
  for(let i=0;i<rgba.length;i+=4)for(let c=0;c<3;c++)rgb[c]+=rgba[i+c]
  const color=rgb.map(v=>v*4/rgba.length)
  if(mean(color)<4)return null
  // Require an actual boundary near the palm, above the background sample.
  // A featureless frame or a black letterbox must not count as support.
  const top=Math.round(hand.y-.1*size)
  if(top<0)return null
  const strip=ctx.getImageData(x-r,top,r*2,y-top).data
  let different=0
  for(let i=0;i<strip.length;i+=4){
    if(Math.abs(strip[i]-color[0])+Math.abs(strip[i+1]-color[1])+Math.abs(strip[i+2]-color[2])>50)different++
  }
  return different>strip.length*.025?color:null
}

function observe(pull,points,angles,ctx,anchor){
  const {width,height}=ctx.canvas
  const p=points.map(([x,y,,v])=>v>=.5&&x>.005&&x<.995&&y>.005&&y<.995?{x:x*width,y:y*height,v}:null)
  const center=i=>p[i]&&p[i+1]?mid(p[i],p[i+1]):p[i]||p[i+1]
  const shoulder=center(11),hip=center(23)
  if(!shoulder||!hip)return
  const size=dist(shoulder,hip)
  if(size<.085*Math.min(width,height))return
  const sides=[0,1].filter(i=>p[11+i]&&p[13+i]&&p[15+i]&&Number.isFinite(angles[i]))
  if(pull){
    if(sides.length!==2||hip.y-shoulder.y<.78*size||!center(27))return
    const grips=sides.map(i=>p[19+i]||p[17+i]||p[15+i])
    const wrists=[p[15],p[16]]
    const angle=mean(angles)
    if(wrists.some(w=>w.y>shoulder.y+.25*size)||Math.abs(angles[0]-angles[1])>43)return
    const foot=center(27)
    if(foot.y<hip.y+.28*size)return
    const overhead=wrists.every(w=>w.y<shoulder.y-.5*size)
    const extended=angle>=137&&overhead
    // The face can obscure the center of the bar at the top. Verify it
    // when acquiring the hang and on the way back down.
    const bar=extended&&barVisible(ctx,grips[0],grips[1],size)
    return {angle,shoulder,hip,size,foot,hands:wrists,extended:bar,
      bent:angle<=108&&shoulder.y-mean(grips.map(g=>g.y))<.45*size}
  }
  const side=anchor?.side??sides.sort((a,b)=>p[15+b].v-p[15+a].v)[0]
  if(!sides.includes(side)||Math.abs(shoulder.x-hip.x)<.73*size)return
  const wrist=p[15+side],hand=p[19+side]||p[17+side],foot=p[31+side]||p[32-side]
  const ankle=p[27+side]||p[28-side]
  if(!hand||!foot||!ankle||!p[23+side])return
  const s=p[11+side],h=p[23+side]
  const reach=foot.x-s.x
  if(Math.abs(reach)<1.65*size||(h.x-s.x)*reach<=0)return
  const projected=s.y+(ankle.y-s.y)*(h.x-s.x)/reach
  const angle=angles[side]
  if(Math.abs(h.y-projected)>.42*size||hand.y<s.y+.18*size||
    hand.y<wrist.y-.09*size||foot.y<ankle.y-.07*size||
    Math.abs(hand.y-foot.y)>.48*Math.abs(hand.x-foot.x)+.12*size||
    Math.abs(wrist.x-s.x)>.94*size)return
  const color=surface(ctx,hand,size)
  if(!color)return
  return {angle,side,shoulder:s,hip:h,foot,size,color,hands:[wrist],
    extended:angle>=140&&wrist.y>s.y+.62*size&&Math.abs(wrist.x-s.x)<.6*size,
    bent:angle<=112}
}

export function supportTracker(id){
  const pull=id==='pullup'
  let base=null, last=-Infinity, reps=0,range=null, bottom=false, hits=0
  let start=0,turned=0,low=180,high=0,armed=false
  function clear(){base=null;bottom=false;hits=0;armed=false}
  return (points,angles,ctx,time,reset=false)=>{
    if(reset||time<=last||time-last>700)clear()
    const frame=observe(pull,points,angles,ctx,base)
    const result=(phase,cue='')=>({phase,cue,reps,range,angle:frame?Math.round(frame.angle):null})
    if(!frame){
      hits=0
      if(time-last>240)clear()
      return result('Check setup',setup[id])
    }
    last=time
    if(!base){
      if(!frame.extended)return result(pull?'Show the bar':'Start in a plank',setup[id])
      base=frame;start=time;high=low=frame.angle
      return result('Hold the start')
    }
    const size=base.size
    const moved=frame.hands.some((hand,i)=>dist(hand,base.hands[i])>.21*size)
    const shifted=!pull&&(dist(frame.foot,base.foot)>.24*size||
      mean(frame.color.map((v,i)=>Math.abs(v-base.color[i])))>65)
    if(moved||shifted||Math.abs(frame.size-size)>.38*size){
      clear()
      return result('Support moved',pull?'Keep both hands fixed on the pull-up bar.':'Keep your hands and feet planted on the surface.')
    }
    const sign=pull?-1:1
    const chest=sign*(frame.shoulder.y-base.shoulder.y)/size
    const hips=sign*(frame.hip.y-base.hip.y)/size
    if(!armed){
      if(!frame.extended){clear();return result('Check setup',setup[id])}
      if(time-start>=85)armed=true
      return result(armed?(pull?'Hang detected':'Plank detected'):'Hold the start')
    }
    low=Math.min(low,frame.angle);high=Math.max(high,frame.angle)
    if(!bottom){
      const movedBody=chest>=(pull ? .31 : .22)&&hips>=(pull ? .2 : .065)
      const feetLifted=!pull||base.foot.y-frame.foot.y>.10*size
      hits=frame.bent&&movedBody&&feetLifted?hits+1:0
      if(hits>=2&&time-start>=220){bottom=true;turned=time;hits=0}
      else if(frame.bent&&!movedBody)return result('Check movement',pull?'Pull your body up toward the bar.':'Lower your chest and hips together.')
    }else{
      hits=frame.extended&&Math.abs(chest)<.19&&Math.abs(hips)<.2?hits+1:0
      if(hits>=2&&time-turned>=140&&high-low>=38){
        reps++;range=Math.round(high-low)
        base=frame;start=time;high=low=frame.angle;bottom=false;hits=0
        return result('Rep complete')
      }
    }
    return result(pull?(bottom?'Return to hang':'Pull up'):(bottom?'Press up':'Lower your chest'))
  }
}
