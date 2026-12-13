import {test} from 'node:test'
import assert from 'node:assert/strict'
import {supportTracker} from './src/support.js'

function scene(bar=true){
  return {canvas:{width:640,height:480},getImageData(x,y,w,h){
    const data=new Uint8ClampedArray(w*h*4).fill(150)
    for(let i=0;i<h;i++)if(bar&&(Math.abs(y+i-60)<5||Math.abs(y+i-347)<5))data.fill(30,i*w*4,(i+1)*w*4)
    return {data}
  }}
}
function pose(pull,amount,moving=false){
  const p=Array.from({length:33},()=>[0,0,0,0])
  const put=(i,x,y)=>{p[i]=[x/640,y/480,0,.99]}
  const lift=moving?0:amount
  for(const side of [0,1]){
    const sign=side?1:-1
    if(pull){
      put(11+side,320+sign*30,172-77*lift)
      put(13+side,320+sign*60,120)
      put(15+side,320+sign*60,69+(moving?90*amount:0))
      put(19+side,320+sign*60,60+(moving?90*amount:0))
      put(23+side,320+sign*20,290-70*lift)
      put(27+side,320+sign*22,440-60*lift)
    }else{
      put(11+side,170,200+85*lift)
      put(13+side,195,270)
      put(15+side,171,340-(moving?90*amount:0))
      put(19+side,150,350-(moving?90*amount:0))
      put(23+side,310,240+42*lift)
      put(27+side,510,313)
      put(31+side,515,350)
    }
  }
  return p
}
function simulate(id,{bar=true,moving=false,adjust=()=>{}}={}){
  const track=supportTracker(id),ctx=scene(bar)
  let result
  for(const [i,f] of [0,0,0,.3,.65,1,1,1,.5,.1,0,0].entries()){
    const p=pose(id==='pullup',f,moving)
    adjust(p,i)
    result=track(p,[160-73*f,160-73*f],ctx,i*100)
  }
  return result.reps
}
for(const id of ['pullup','pushup']){
  test(id+' counts a supported full cycle',()=>assert.equal(simulate(id),1))
  test(id+' rejects moving hands and static torso',()=>assert.equal(simulate(id,{moving:true}),0))
  test(id+' rejects missing support during the turn',()=>assert.equal(simulate(id,{adjust(p,i){
    if(i>=4&&i<=8){p[15][3]=0;p[16][3]=0}
  }}),0))
}
test('no visible bar',()=>assert.equal(simulate('pullup',{bar:false}),0))
test('feet remain on ground',()=>assert.equal(simulate('pullup',{adjust(p){
  p[27][1]=p[28][1]=440/480
}}),0))
test('push-up requires visible space below palms',()=>assert.equal(simulate('pushup',{adjust(p){
  p[19][1]=p[20][1]=.99
}}),0))
test('supine press has hands above shoulders',()=>assert.equal(simulate('pushup',{adjust(p){
  for(const i of [15,16,19,20])p[i][1]=.15
}}),0))
test('push-up requires palm boundary against surface',()=>assert.equal(simulate('pushup',{bar:false}),0))
