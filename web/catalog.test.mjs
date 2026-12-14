import muscles from './src/muscles.json' with {type:'json'}
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import data from './src/guides.json' with {type:'json'}

test('Catalog has distinct IDs, instructions and packaged photos',()=>{
  assert.equal(new Set(data.map(x=>x.id)).size,data.length)
  for(const item of data){
    assert.ok(item.steps.length>=2 && item.steps.every(Boolean), item.id)
    assert.ok(item.areas.includes(item.area),item.id)
    if(item.sprite)assert.ok(item.sprite%10>0, item.id)
    const assets=item.sprite?['g'+Math.floor(item.sprite/10)+'.png']:item.photos.map(p=>'exercises/'+p)
    for(const path of assets)assert.ok(existsSync(new URL('./public/'+path,import.meta.url)),path)
  }
})

test('Shared movements, holds and carries',()=>{
  const find=id=>data.find(x=>x.id===id)
  assert.deepEqual(find('hammer_curl').areas,['Biceps','Forearms'])
  assert.deepEqual(find('romanian_deadlift').areas,['Hamstrings','Glutes'])
  assert.equal(find('hollow_body_hold').unit,'s')
  assert.equal(data.find(x=>x.aliases.includes('Farmer’s Carries')).unit,'m')
})

test('Every exercise has an anatomical profile with distinct roles',()=>{
  assert.deepEqual(Object.keys(muscles).sort(),data.map(x=>x.id).sort())
  for(const [id,{focus,primary,secondary}] of Object.entries(muscles)){
    assert.ok(focus && primary.length && (secondary.length || id==='leg_extension'),id)
    const names=[...primary,...secondary]
    assert.equal(new Set(names).size,names.length,id)
    assert.ok(names.every(m=>m.trim().length>2),id)
  }
})

test('Incline dumbbell press and calf variants retain their specific emphasis',()=>{
  assert.equal(muscles.incline_bench_press.focus,'Upper chest')
  assert.match(muscles.incline_bench_press.primary[0],/Pectoralis major .*clavicular head/)
  assert.deepEqual(muscles.incline_bench_press.secondary,['Anterior deltoid','Triceps brachii'])
  assert.equal(muscles.seated_calf_raise.primary[0],'Soleus')
  assert.match(muscles.standing_calf_raise.primary[0],/Gastrocnemius/)
})
