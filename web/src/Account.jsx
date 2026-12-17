import {useEffect,useRef,useState} from 'react'
import {Cloud, RefreshCw, X} from 'lucide-react'
import './account.css'
import GoogleAccess from './GoogleAccess.jsx'

export function JournalStatus({journal:j}) {
  const [confirm,setConfirm]=useState(false)
  return <section className="cloud">
    <div className="cloud-row">
      <Cloud size={20}/>
      <div><strong>{j.user?'Signed in as '+j.user.username:'Your workout history'}</strong>
        <p>{j.user?'Sets are saved to your account.':'Sign in or create an account to save and view sets on any device.'}</p></div>
      {j.user&&<button className="square" aria-label="Refresh history" disabled={j.busy} onClick={j.refresh}><RefreshCw size={17}/></button>}
      <button className="secondary" disabled={!j.ready||j.busy} onClick={j.user?j.logout:j.show}>{!j.ready?'Connecting…':j.user?'Sign out':'Sign in'}</button>
    </div>
    {j.legacy>0&&<div className="transfer">
      <strong>{j.legacy} older {j.legacy===1?'set':'sets'} on this browser</strong>
      {j.user?<><p>Import only your own sets. This moves them to <b>{j.user.username}</b> and clears the old browser copy after the server confirms every set.</p>
      {confirm?<><button className="primary" disabled={j.busy} onClick={j.migrate}>Confirm import to {j.user.username}</button> <button className="text-button" disabled={j.busy} onClick={()=>setConfirm(false)}>Cancel</button></>:<button className="text-button" onClick={()=>setConfirm(true)}>Import previous sets</button>}</>:<p>Sign in to move them to your account.</p>}
    </div>}
  </section>
}

export default function Account({journal:j}){
  const dialog=useRef()
  const [mode,setMode]=useState('login')
  const [mismatch,setMismatch]=useState(false)
  const [switched,setSwitched]=useState(false)
  const [username,setUsername]=useState('')
  const register=mode==='register'
  function submit(event){
    event.preventDefault()
    const form=event.currentTarget
    const {confirm_password,...body}=Object.fromEntries(new FormData(form))
    if(register && confirm_password!==body.password){
      setMismatch(true)
      form.elements.confirm_password.focus()
      return
    }
    j.authenticate(mode,body)
  }
  function switchMode(next){
    setMismatch(false)
    setSwitched(true)
    j.clearError()
    setMode(next)
  }
  const labels={login:'Sign in',register:'Create account',recover:'Reset password'}
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog className="account" aria-label="Workout account" ref={dialog} onCancel={e=>{e.preventDefault();if(!j.busy&&!j.code)j.close()}}>
    <div className={j.code?'recovery-card':`auth-stage ${register?'is-registering':''} ${switched?'has-switched':''}`}>
    {!j.code&&[false,true].map(right=>
      <div key={String(right)} aria-hidden={right!==register} className={`auth-poster ${right?'poster-right':'poster-left'}`}>
        <span>Kinetic</span>
        <svg className="auth-wave" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M 72 0 C 87 14 103 28 94 49 C 87 67 76 79 84 100 H 102 V 0 Z" />
        </svg>
      </div>)}
    <section key={mode} className={j.code?'':'auth-form'}>
    <header className="section-heading"><h2>{j.code?'Save your recovery code':labels[mode]}</h2>
    {!j.code&&<button className="square" onClick={j.close} disabled={j.busy} aria-label="Close"><X size={20}/></button>}</header>
    {j.code?<><p>Store this code and your username <b>{j.user.username}</b> in a password manager. This is the only way to reset your password. The code is shown once.</p>
      <code>{j.code}</code><button className="primary" onClick={j.close}>I saved my code</button></>:
    <>
    {mode!=='recover'&&<GoogleAccess register={register} journal={j}/>}
    <form onSubmit={submit} onChange={()=>setMismatch(false)}>
      <label>Username<input name="username" value={username} onChange={e=>setUsername(e.target.value)} required autoComplete="username" pattern="[A-Za-z0-9_.\-]{3,40}" title="3–40 letters, numbers, periods, underscores or hyphens" maxLength="40"/></label>
      {mode==='recover'&&<label>Recovery code<input name="recovery" required autoComplete="off" maxLength="128"/></label>}
      <label>{mode==='recover'?'New password':'Password'}<input type="password" name="password" required minLength="12" maxLength="128" autoComplete={mode==='login'?'current-password':'new-password'}/></label>
      {register&&<label>Confirm password<input type="password" name="confirm_password" required maxLength="128"
        autoComplete="new-password" aria-invalid={mismatch} aria-describedby={mismatch?'password-error':undefined}/></label>}
      {mismatch&&<p className="notice" id="password-error" role="alert">Passwords do not match. Enter the same password twice.</p>}
      {mode!=='login'&&<p>Use at least 12 characters. You’ll receive a one-time recovery code.</p>}
      <button className="primary" disabled={j.busy}>{j.busy?'Connecting…':labels[mode]}</button>
      <div>{Object.keys(labels).filter(k=>k!==mode).map(k=><button key={k} type="button" disabled={j.busy} className="text-button" onClick={()=>switchMode(k)}>{labels[k]}</button>)}</div>
    </form></>}
    {!mismatch&&j.error&&<p className="notice" role="alert">{j.error}</p>}
    </section>
    </div>
  </dialog>
}
