import {test} from 'node:test'
import assert from 'node:assert/strict'
import {curlTracker} from './src/curl.js'
const cycle=[165,161,156,143,117,94,72,56,67,82,103,134,148,164,160]
function run(left,right,interval=80){
  const track=curlTracker()
  let result
  for(let i=0;i<Math.max(left.length,right.length);i++)result=track([left[i]??null,right[i]??null],i*interval)
  return result.reps
}
test('visible arm can count alone',()=>{
  assert.equal(run(cycle,[]),1)
  assert.equal(run([],cycle),1)
  assert.equal(run(cycle,cycle.map(()=>168)),1)
})
test('paired and alternating',()=>{
  assert.equal(run(cycle,cycle),1)
  assert.equal(run(cycle,[165,165,...cycle]),1)
  const still=cycle.map(()=>160)
  assert.equal(run([...cycle,...still],[...still,...cycle]),2)
})
test('require complete cycles on one arm',()=>{
  assert.equal(run(cycle.slice(0,9),cycle.slice(9)),0)
  assert.equal(run([160,160,80,160,160,160],[]),0)
  assert.equal(run(cycle.map(v=>Math.max(v,115)),[]),0)
  assert.equal(run([...cycle.slice(0,8),...Array(12).fill(null),...cycle.slice(8)],[]),0)
  assert.equal(run([...cycle,...cycle],[]),2)
})
