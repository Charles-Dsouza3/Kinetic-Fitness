import MuscleProfile from './MuscleProfile'
import Account, {JournalStatus} from './Account'
import {useJournal} from './useJournal'
import { useEffect, useState } from 'react'
import { ArrowDownToLine, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Crosshair, Dumbbell, LayoutGrid, Monitor, NotebookPen, RotateCcw, Timer } from 'lucide-react'
import FormLab from './FormLab.jsx'
import Movement from './Movement.jsx'
import Appearance from './Appearance.jsx'
import { useAppearance } from './useAppearance.js'
import { exercises, exportJournal, readStore } from './fitness.js'

import Explore from './Explore'
import { catalog, lookup, initial } from './catalog'

const navs = [
  { name: 'Overview', Icon: LayoutGrid },
  { name: 'Form Lab', Icon: Crosshair },
  { name: 'Exercises', Icon: Dumbbell },
  { name: 'Programs', Icon: CalendarDays },
  { name: 'Library', Icon: BookOpen },
  { name: 'Journal', Icon: NotebookPen },
]
const day = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' })
const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' })
const findExercise = id => lookup[id]

function RestTimer() {
  const [ends, setEnds] = useState(null)
  const [left, setLeft] = useState(90)
  const [duration, setDuration] = useState(90)
  useEffect(() => {
    if (!ends) return
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((ends - Date.now()) / 1000))
      setLeft(seconds)
      if (!seconds) setEnds(null)
    }, 200)
    return () => clearInterval(timer)
  }, [ends])
  function toggle() {
    setLeft(duration)
    setEnds(ends ? null : Date.now() + duration * 1000)
  }
  return <section className="rest-timer">
    <div className="timer-label"><Timer size={17} aria-hidden="true" /><h3>Rest timer</h3></div>
    <div className="timer-row">
      <output aria-label="Rest time remaining">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</output>
      <button className="secondary" onClick={toggle}>{ends && <RotateCcw size={14} aria-hidden="true" />}{ends ? 'Reset' : left ? 'Start' : 'Restart'}</button>
    </div>
    <div className="timer-options" aria-label="Rest duration">
      {[60, 90, 120].map(n => <button key={n} type="button" disabled={Boolean(ends)} aria-pressed={duration === n} onClick={() => { setDuration(n); setLeft(n) }}>{n} sec</button>)}
    </div>
    {!left && <p className="notice" role="status">Rest complete.</p>}
  </section>
}

function PageHeading({ title, children, aside }) {
  return <div className="page-heading"><div><h1>{title}</h1>{children && <p>{children}</p>}</div>{aside}</div>
}

function Overview({ journal, jump, records, openLab, chosen, tone, planner, update, log, manage }) {
  const split = planner.splits[planner.active]
  const current = split.days[planner.index]
  const [now] = useState(() => Date.now())
  const exercise = findExercise(chosen)
  const recent = records.filter(record => now - Date.parse(record.at) < 7 * 86400000)
  return <>
    <PageHeading title="Training" aside={<time className="date" dateTime={new Date(now).toISOString().slice(0, 10)}>{day.format(now)}</time>} />
    <section className="feature" aria-label="Form Lab">
      <div className="feature-copy">
        <h2>Check your<br />{' '}<em>form.</em></h2>
        <p>See your reps, range of motion, and coaching cues from a camera or workout clip.</p>
        <button className="primary" onClick={() => openLab(chosen)}>Open Form Lab <ArrowUpRight size={18} aria-hidden="true" /></button>
      </div>
      <div className="feature-photo">
        <img src="/between-sets.webp" width="1280" height="853" alt="An athlete adjusts her dumbbells between sets." fetchPriority="high" />
      </div>
    </section>
    <div className="workbench">
      <section className="studio-section" aria-labelledby="studio-heading">
        <header className="section-heading"><h2 id="studio-heading">Movement studio</h2><button className="text-button" onClick={() => jump('Library')}>Exercise library <ArrowRight size={15} aria-hidden="true" /></button></header>
        <Movement key={chosen} exercise={chosen} name={exercise.name} equipment={exercise.equipment} tone={tone} />
      </section>
      <section className="session" aria-labelledby="plan-heading">
        <header className="section-heading"><h2 id="plan-heading">{split.name}</h2><button className="text-button" onClick={manage}>Edit split</button></header>
        <select className="today" aria-label="Workout day" value={planner.index} onChange={e=>update({index:+e.target.value})}>{split.days.map((d,i)=><option key={i} value={i}>{d.name}</option>)}</select>
        {!current.items.length && <div className="filters"><button className="primary" onClick={()=>jump('Programs')}>Browse programs</button><button className="secondary" onClick={()=>jump('Exercises')}>Add exercises</button></div>}
        <ul className="plan-list">{current.items.map(({id, sets, reps}) => <li key={id}>
          <button onClick={() => findExercise(id).view ? openLab(id) : log(id)}><span><strong>{findExercise(id).name}</strong><small>{findExercise(id).view?'Form Lab':'Log set'} · {findExercise(id).equipment}</small></span><span className="set-target">{sets} × {reps}{lookup[id].unit}</span><ArrowUpRight size={15} aria-hidden="true" /></button>
        </li>)}</ul>
        <RestTimer />
      </section>
    </div>
    <section className="week">
      <header className="section-heading"><h2>Last 7 days</h2><button className="text-button" onClick={() => jump('Journal')}>Training journal <ArrowRight size={15} aria-hidden="true" /></button></header>
      {journal.user?<dl className="stats">
        <div><dt>Sets</dt><dd>{recent.length}</dd></div>
        <div><dt>Reps</dt><dd>{recent.reduce((sum, record) => sum + (record.unit ? 0 : record.reps), 0)}</dd></div>
        <div><dt>Exercises</dt><dd>{new Set(recent.map(record => record.exercise)).size}</dd></div>
      </dl>:<button className="secondary" onClick={journal.show} disabled={!journal.ready}>Sign in to view activity</button>}
    </section>
  </>
}

function Library({ chosen, select, openLab, tone }) {
  const exercise = findExercise(chosen)
  return <section className="tool-page">
    <PageHeading title="Exercise library">Study each lift from different angles and at your own pace.</PageHeading>
    <div className="library-layout">
      <div className="library-list" aria-label="Choose an exercise">{exercises.map(item => <button key={item.id} aria-pressed={item.id === chosen} onClick={() => select(item.id)}><span><strong>{item.name}</strong><small>{item.area} · {item.equipment}</small></span><ArrowRight size={17} aria-hidden="true" /></button>)}</div>
      <div className="library-stage">
        <Movement key={chosen} exercise={chosen} name={exercise.name} equipment={exercise.equipment} tone={tone} />
        <div className="library-caption"><div><p>{exercise.tip}</p><small>Camera setup · {exercise.view}</small></div><button className="primary" onClick={() => openLab(chosen)}>Analyze a set <ArrowUpRight size={17} aria-hidden="true" /></button></div>
        <MuscleProfile id={chosen}/>
      </div>
    </div>
  </section>
}

function Journal({ records, onSave, preset, journal }) {
  const [selection,setSelection]=useState(preset)
  const unit=lookup[selection]?.unit
  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const form=event.currentTarget
    const saved=await onSave({ unit, exercise: fields.get('exercise'), reps: Number(fields.get('reps')), kg: fields.get('kg') === '' ? null : Number(fields.get('kg')), source: 'Manual' })
    if(saved) form.reset()
  }
  return <section className="tool-page">
    <PageHeading title="Training journal" aside={<button className="secondary" disabled={!records.length} onClick={() => exportJournal(records)}><ArrowDownToLine size={16} aria-hidden="true" /> Export CSV</button>}>Review your sets and log the work you do off camera.</PageHeading>
    <JournalStatus key={journal.user?.id} journal={journal}/>
    {journal.user&&<><form className="journal-form" onSubmit={submit}>
      <label>Exercise<select name="exercise" value={selection} onChange={e=>setSelection(e.target.value)}>{catalog.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>{{s:'Seconds',m:'Meters'}[unit]||'Reps'}<input key={selection} name="reps" type="number" min="1" max="999" required placeholder="10" /></label>
      <label>Load (kg)<input name="kg" type="number" min="0" max="999" step=".25" placeholder="Optional" /></label>
      <button className="primary" type="submit" disabled={journal.busy}>{journal.busy?"Saving…":"Log set"}</button>
    </form>
    <div className="journal-results">
      <header className="section-heading"><h2>Logged sets</h2></header>
      {records.length ? <div className="table-scroll"><table><thead><tr>{['Date', 'Exercise', 'Reps / time / distance', 'Load', 'Source'].map(name => <th key={name} scope="col">{name}</th>)}</tr></thead>
        <tbody>{records.map(record => <tr key={record.id}><td>{shortDate.format(new Date(record.at))}</td><td>{findExercise(record.exercise)?.name ?? record.exercise}</td><td>{record.reps}{record.unit}</td><td>{record.kg == null ? '—' : record.kg + ' kg'}</td><td>{record.source}</td></tr>)}</tbody></table></div> :
        <div className="journal-empty"><NotebookPen size={24} aria-hidden="true" /><p>Your first set goes here.</p><small>Log it above or save a completed set from Form Lab.</small></div>}
    </div></>}
  </section>
}

export default function App() {
  const appearance = useAppearance()
  const [planner,setPlanner]=useState(()=>readStore('kinetic-planner-v1',initial))
  const [preset,setPreset]=useState('biceps_curl')
  const [manage,setManage]=useState(false)
  function update(patch){
    const next={...planner,...patch}
    setPlanner(next)
    try {localStorage.setItem('kinetic-planner-v1',JSON.stringify(next))}
    catch {setStorageError(true)}
  }
  function log(id){setPreset(id);jump('Journal')}
  function study(id){select(id);jump('Library')}
  const [page, setPage] = useState('Overview')
  const [chosen, select] = useState('biceps_curl')
  const journal=useJournal()
  const {records,save}=journal
  const [storageError, setStorageError] = useState(false)
  useEffect(() => { document.title = page + ' | Kinetic' }, [page])
  function jump(next, editing=false) {
    setManage(editing)
    setPage(next)
    window.scrollTo(0, 0)
  }
  const openLab = id => { select(id); jump('Form Lab') }
  return <div className="app-shell" data-kinetic-theme={appearance.tone}>
    <a href="#main" className="skip">Skip to main content</a>
    <header className="sidebar">
      <button className="brand" aria-label="Kinetic home" onClick={() => jump('Overview')}><span className="brand-mark"><Dumbbell size={19} strokeWidth={2.45} aria-hidden="true" /></span>Kinetic</button>
      <nav aria-label="Main navigation">{navs.map(({name, Icon}) => <button key={name} aria-current={page === name ? 'page' : undefined} onClick={() => jump(name)}><Icon size={18} aria-hidden="true" />{name}</button>)}</nav>
      <Appearance preference={appearance.preference} change={appearance.change} />
      <div className="local"><Monitor size={16} aria-hidden="true" /><span>{journal.user?'Journal · '+journal.user.username:'Sign in from Journal to save sets'}</span></div>
    </header>
    <main id="main" tabIndex="-1">
      {storageError && <p className="notice" role="status">Storage is unavailable. Planner changes may be lost.</p>}
      {journal.open&&<Account journal={journal}/>}
      {journal.error&&!journal.open&&<p className="notice" role="alert">{journal.error} <button className="text-button" onClick={journal.refresh}>Refresh journal</button></p>}
      {page === 'Overview' && <Overview journal={journal} planner={planner} update={update} log={log} manage={()=>jump("Exercises",true)} jump={jump} records={records} openLab={openLab} chosen={chosen} tone={appearance.tone} />}
      {page === 'Form Lab' && <FormLab journal={journal} selected={chosen} onSelect={select} onSave={save} />}
      {page === 'Library' && <Library chosen={chosen} select={select} openLab={openLab} tone={appearance.tone} />}
      {['Exercises','Programs'].includes(page) && <Explore key={page} {...{page,planner,update,jump,log,study,openLab}} editOnLoad={manage}/>}
      {page === 'Journal' && <Journal journal={journal} preset={preset} records={records} onSave={save} />}
    </main>
  </div>
}
