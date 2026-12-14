import MuscleProfile from './MuscleProfile'
import muscles from './muscles.json'
import { useState, useRef, useEffect } from 'react'
import Model from 'react-body-highlighter'
import { Bookmark, ArrowUpRight, Plus, Check, Search, X, ChevronUp, CalendarDays } from 'lucide-react'
import { catalog, groups, lookup, programs } from './catalog'
import './explore.css'

function Body({area}) {
  const back = ['Back','Triceps','Hamstrings','Glutes','Calves','Traps'].includes(area)
  const legs = ['Quads','Hamstrings','Glutes','Calves'].includes(area)
  return <div className={'anatomy '+(legs?'legs':'')} aria-hidden="true">
    <Model type={back?'posterior':'anterior'} bodyColor="var(--body)" highlightedColors={['var(--muscle)']} data={[{name:area,muscles:groups[area]}]} />
  </div>
}

function Dialog({title,close,children}) {
  const ref = useRef()
  useEffect(()=>{
    const el=ref.current
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog ref={ref} aria-label={title} onCancel={close}>
    <header className="section-heading"><h2>{title}</h2><button className="square" aria-label="Close" onClick={close}><X size={19}/></button></header>
    {children}
  </dialog>
}

const normalize = s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
const muscleAliases = {
  'rear delt':'posterior deltoid','front delt':'anterior deltoid','side delt':'lateral deltoid',
  'upper pec':'upper chest','lower pec':'lower chest','pec':'pectoralis major'
}
function matchesExercise(e,query) {
  const profile=muscles[e.id]
  const names=[profile.focus,...profile.primary,...profile.secondary].map(normalize)
  const term=normalize(query.trim().toLowerCase().replace(/delts?\b/g,'delt').replace(/pecs\b/g,'pec'))
  const anatomical=Object.entries(muscleAliases).find(([key])=>normalize(key)===term)
  if(anatomical)return names.some(n=>n.includes(normalize(anatomical[1])))
  if(['upperchest','lowerchest','uppertraps','lowertraps'].includes(term))return names.some(n=>n.includes(term))
  const fields=[e.name,...e.aliases,...e.areas,e.equipment,...names,
    e.area==='Quads'?'quadriceps':e.area==='Abs'?'core':e.area==='Glutes'?'hips':''].map(normalize)
  return query.split(/[\s-]+/).every(word=>fields.some(f=>f.includes(normalize(word).replace(/s$/,''))))
}
function Preview({item,frame=0}) {
  if(item.photos) return <img className="demonstration" loading="lazy"
    src={'/exercises/'+item.photos[frame]} alt={item.name+' · photo '+(frame+1)}/>
  const tile=item.sprite%10-1
  return <span className="demonstration generated" role="img" aria-label={item.name+' · AI preview'}
    style={{backgroundImage:'url(/g'+Math.floor(item.sprite/10)+'.png)',backgroundPosition:(tile%3*50)+'% '+(Math.floor(tile/3)*50)+'%'}}/>
}

function About({item,close,add,log,openLab,study,added}) {
  return <Dialog title={item.name} close={close}>
    <small>{item.areas.join(' · ')} · {item.equipment}</small>
    <div className="guide-photos"><Preview item={item}/>{item.photos&&<Preview item={item} frame={1}/>}</div>
    {item.photos?<small>Photos · <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noreferrer">Free Exercise DB</a> · {item.credit}</small>:
      <small>AI-generated preview · Equipment and positioning may vary.</small>}
    <MuscleProfile id={item.id}/>
    <h3>How to perform</h3>
    <ol>{item.steps.map(step=><li key={step}>{step}.</li>)}</ol>
    <div className="filters"><button className="primary" onClick={()=>{close();add(item.id)}}>{added?'Edit target':'Add to split'}</button>
    <button className="secondary" onClick={()=>log(item.id)}>Log set</button>
    {item.view&&<><button className="text-button" onClick={()=>study(item.id)}>3D demo</button><button className="text-button" onClick={()=>openLab(item.id)}>Form Lab</button></>}</div>
  </Dialog>
}
function Filter({label,options,value,set}) {
  return <select aria-label={label} value={value} onChange={e=>set(e.target.value)}>
    <option value="">{label}</option>{options.map(v=><option key={v}>{v}</option>)}
  </select>
}

function Poster({plan}) {
  const i=programs.indexOf(plan)
  const colors=['#d2ac77','#a6beba','#df9078','#a7ad85','#ccb4ce','#cdad8b','#9eafc3','#ce9073','#b5bda4']
  return <div className="poster" aria-hidden="true" style={{backgroundColor:colors[i]}}>
    <svg viewBox="-34 0 320 170" preserveAspectRatio="xMidYMid slice">
      {Array.from({length:40},(_,n)=><ellipse key={n} cx={222+n*.8} cy="85" rx={91+i*2} ry={23+n*1.2}
        transform={'rotate('+(i*21+n*(2+i%3))+' 226 85)'} fill="none" stroke="currentColor" strokeWidth="1.15"/>)}
    </svg>
    <span>0{plan.days.length}</span><b>Days / week</b>
  </div>
}

function Programs({query,adopt}) {
  const [plan,preview]=useState(null)
  const [filters,set]=useState({})
  const fields={level:'All levels',goal:'All goals',kit:'All equipment',frequency:'Any schedule'}
  const list=programs.map(p=>({...p,frequency:p.days.length+' days'}))
  const shown=programs.filter((p,i)=>Object.keys(fields).every(k=>!filters[k]||list[i][k]===filters[k]) &&
    normalize([p.name,p.goal,p.level,p.kit,list[i].frequency,...p.days.flatMap(d=>d.items.map(t=>lookup[t.id].name))].join(' ')).includes(normalize(query)))
  return <>
    <div className="filters">{Object.entries(fields).map(([k,label])=><Filter key={k} label={label} value={filters[k]||''} options={[...new Set(list.map(p=>p[k]))]} set={v=>set({...filters,[k]:v})}/>)}
      {Object.values(filters).some(Boolean)&&<button className="text-button" onClick={()=>set({})}>Reset filters</button>}</div>
    {!shown.length && <p>No programs match. Try a different search or reset the filters.</p>}
    {['Beginner','Intermediate','Advanced'].map(level=>{
      const plans=shown.filter(p=>p.level===level)
      return plans.length>0 && <section key={level} className="collection"><header className="section-heading"><h2>{level}</h2></header>
        <div className="covers">{plans.map(p=><button key={p.name} onClick={()=>preview(p)}>
          <Poster plan={p}/><strong>{p.name}<ArrowUpRight size={17}/></strong>
          <small>{p.goal} · {p.kit} · {p.days.length} days/week</small>
        </button>)}</div></section>
    })}
    {plan && <Dialog title={plan.name} close={()=>preview(null)}>
      <small>{plan.level} · {plan.goal} · {plan.kit}</small><p>{plan.description}</p>
      <p>Sets × reps, per side where applicable. Adjust targets to your level.</p>
      {plan.days.map((d,i)=><details key={i} open={i===0}>
        <summary>Day {i+1} · {d.name}<small>{d.items.length} exercises · ~{Math.round((d.items.reduce((s,t)=>s+t.sets,0)*2.5+5)/5)*5} min</small></summary>
        {d.items.map(t=><div className="lineup" key={t.id}><span>{lookup[t.id].name}<small>{muscles[t.id].focus} · {lookup[t.id].equipment}</small></span>{t.sets} × {t.reps}</div>)}
      </details>)}
      <button className="primary wide" onClick={()=>{adopt(plan);preview(null)}}>Use program <Plus size={16}/></button>
      <small>Saves a new split and keeps your previous ones.</small>
    </Dialog>}
  </>
}

function Exercises({query,planner,update,add,openLab,study,log}) {
  const [detail,show]=useState(null)
  const [group,choose]=useState('')
  const [kit,setKit]=useState('')
  const [saved,toggle]=useState(false)
  const {favorites,index,splits,active}=planner
  const current=splits[active].days[index]
  useEffect(()=>{
    const strip=document.querySelector('.muscles')
    const button=strip.querySelector('[aria-pressed=true]')
    if(button)strip.scrollLeft=button.offsetLeft-(strip.clientWidth-button.clientWidth)/2
  },[group])
  const shown=catalog.filter(e=>(!group||e.areas.includes(group))&&(!kit||kit===e.equipment)&&(!saved||favorites.includes(e.id))&&
    matchesExercise(e,query))
  return <>
    <div className="filters">
      <Filter label="All equipment" value={kit} set={setKit} options={[...new Set(catalog.map(e=>e.equipment))].sort()}/>
      <button className="secondary" aria-pressed={saved} onClick={()=>toggle(!saved)}><Bookmark size={16} fill={saved?'currentColor':'none'}/> Saved</button>
      {(group||kit||saved)&&<button className="text-button" onClick={()=>{choose('');setKit('');toggle(false)}}>Reset filters</button>}
    </div>
    {detail&&<About item={detail} close={()=>show(null)} {...{add,log,openLab,study}} added={current.items.some(t=>t.id===detail.id)}/>}
    <div className={'muscles '+(group||query||kit||saved?'compact':'')}>{Object.keys(groups).map(area=>
      <button key={area} aria-pressed={group===area} onClick={()=>choose(area===group?'':area)}><Body area={area}/>{area}</button>)}</div>
    <header className="section-heading results"><h2>{group||'All exercises'} <small>({shown.length})</small></h2>
      <select aria-label="Add to day" value={index} onChange={e=>update({index:+e.target.value})}>
        {splits[active].days.map((d,i)=><option value={i} key={i}>Add to · {d.name}</option>)}
      </select>
    </header>
    {!shown.length && <p>{saved&&!favorites.length?'Bookmark exercises to see them here.':'No matches. Try another exercise or clear the filters.'}</p>}
    <div className="moves">{shown.map(({id,name,equipment,view})=>{
      const added=current.items.some(t=>t.id===id)
      const marked=favorites.includes(id)
      return <article key={id}>
        <header><button className="open-photo" aria-label={'Preview '+name} onClick={()=>show(lookup[id])}><Preview item={lookup[id]} frame={1}/>{lookup[id].sprite&&<span className="synthetic">AI preview</span>}</button><button className="square" aria-label={'Bookmark '+name} aria-pressed={marked} onClick={()=>update({favorites:marked?favorites.filter(v=>v!==id):[...favorites,id]})}><Bookmark size={18} fill={marked?'currentColor':'none'}/></button></header>
        <strong>{name}</strong><span className="focus-area">{muscles[id].focus}</span><small>{equipment}</small>
        <div className="actions"><button className="text-button" onClick={()=>show(lookup[id])}>About</button><button className="text-button" onClick={()=>log(id)}>Log</button>{view&&<><button className="text-button" onClick={()=>study(id)}>3D</button><button className="text-button" onClick={()=>openLab(id)}>Form Lab</button></>}</div>
        <button className={added?'secondary':'primary'} onClick={()=>add(id)}>{added?<Check size={16}/>:<Plus size={16}/>}{added?'Edit target':'Add to split'}</button>
      </article>
    })}</div>
  </>
}

function Target({item,save,cancel}) {
  return <form className="target" onSubmit={e=>{
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    save({...item,sets:+data.get('sets'),reps:+data.get('reps')})
  }}>
    <label>Sets<input type="number" name="sets" required min="1" max="99" defaultValue={item.sets}/></label>
    <label>{{s:'Seconds',m:'Meters'}[lookup[item.id].unit]||'Reps'}<input type="number" name="reps" required min="1" max="999" defaultValue={item.reps}/></label>
    <button className="primary">Save</button><button type="button" className="text-button" onClick={cancel}>Keep {item.sets} × {item.reps}{lookup[item.id].unit}</button>
  </form>
}

export default function Explore({page,planner,update,jump,editOnLoad,...actions}) {
  const [query,search]=useState('')
  const [editing,edit]=useState(editOnLoad)
  const [target,pick]=useState(null)
  const {splits,active,index}=planner
  const split=splits[active], current=split.days[index]
  const isProgram=page==='Programs'
  function patch(changes,extra={}) {
    update({splits:splits.map((p,i)=>i===active?{...p,...changes}:p),...extra})
  }
  function change(changes){
    patch({days:split.days.map((d,i)=>i===index?{...d,...changes}:d)})
  }
  function adopt(plan){
    let count=0
    while(splits.some(p=>p.name===plan.name+(count?' ('+(count+1)+')':''))) count++
    update({splits:[...splits,{name:plan.name+(count?' ('+(count+1)+')':''),days:plan.days}],active:splits.length,index:0})
    edit(true);pick(null)
  }
  function add(id){
    if(!current.items.some(t=>t.id===id)) change({items:[...current.items,{id,sets:3,reps:lookup[id].unit?20:10}]})
    pick(id);edit(true)
  }
  return <section className="explore">
    <header className="page-heading"><h1>{page}</h1><button className="primary" onClick={()=>edit(true)}><CalendarDays size={16}/>My split</button></header>
    <label className="finder"><Search size={20}/><input type="search" aria-label={'Search '+page} placeholder={isProgram?'Search programs or exercises':'Search exercises or muscles'} value={query} onChange={e=>search(e.target.value)}/></label>
    {isProgram?<Programs query={query} adopt={adopt}/>:<Exercises {...{query,planner,update,add,...actions}}/>}
    {editing&&<Dialog title="My split" close={()=>{edit(false);pick(null)}}>
      <div className="picker"><select aria-label="Active split" value={active} onChange={e=>{update({active:+e.target.value,index:0});pick(null)}}>
        {splits.map((p,i)=><option key={i} value={i}>{p.name}</option>)}</select>
        <button className="secondary" onClick={()=>adopt({name:'Custom split',days:[{name:'Day 1',items:[]}]})}>New split</button></div>
      <div className="picker"><label>Split name<input maxLength={38} value={split.name} onChange={e=>patch({name:e.target.value})} onBlur={()=>patch({name:split.name.trim()||'Split '+(active+1)})}/></label>
        <label>Day name<input maxLength={30} value={current.name} onChange={e=>change({name:e.target.value})} onBlur={()=>change({name:current.name.trim()||'Day '+(index+1)})}/></label></div>
      <div className="filters">{split.days.map((d,i)=><button key={i} className="secondary" aria-pressed={i===index} onClick={()=>{update({index:i});pick(null)}}>{d.name||i+1}</button>)}
        {split.days.length<7&&<button className="text-button" onClick={()=>{patch({days:[...split.days,{name:'Day '+(split.days.length+1),items:[]}]},{index:split.days.length});pick(null)}}>+ Day</button>}</div>
      {!current.items.length&&<p>This day is empty. Pick exercises to start building it.</p>}
      {current.items.map((t,i)=><div key={t.id} className="entry">
        <div className="lineup">
          <button className="text-button" onClick={()=>actions.log(t.id)}>{lookup[t.id].name}</button>
          <button className="secondary" aria-label={'Edit '+lookup[t.id].name} onClick={()=>pick(t.id)}>{t.sets} × {t.reps}{lookup[t.id].unit}</button>
          <button className="square" aria-label={'Move up '+lookup[t.id].name} disabled={!i} onClick={()=>{
            const items=[...current.items]
            items.splice(i-1,0,...items.splice(i,1))
            change({items})
          }}><ChevronUp size={17}/></button>
          <button className="square" aria-label={'Remove '+lookup[t.id].name} onClick={()=>change({items:current.items.filter(x=>x.id!==t.id)})}><X size={17}/></button>
        </div>
        {target===t.id&&<Target item={t} save={value=>{change({items:current.items.map(x=>x.id===t.id?value:x)});pick(null)}} cancel={()=>pick(null)}/>}
      </div>)}
      {current.items.length>0&&<small>Select an exercise to log a set. Select its numbers to edit the target.</small>}
      <div className="filters"><button className="primary" onClick={()=>{edit(false);pick(null);if(isProgram)jump('Exercises')}}>Add exercises</button>
        <button className="secondary" onClick={()=>jump('Overview')}>View workout</button>
        {split.days.length>1&&!current.items.length&&<button className="text-button" onClick={()=>patch({days:split.days.filter((_,i)=>i!==index)},{index:0})}>Remove empty day</button>}
      </div>
      <small>Changes are stored in this browser. The selected day appears on Overview.</small>
    </Dialog>}
  </section>
}
